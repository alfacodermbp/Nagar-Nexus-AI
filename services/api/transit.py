"""Synthetic fixtures and offline GTFS importer. No arbitrary URL fetch in API."""

import csv
import datetime
import io
import json
import math
import time
import zipfile
from collections import defaultdict
from typing import ClassVar

import networkx as nx
from engine import model, point, snap
from kanpur import distance
from pydantic import BaseModel, Field, model_validator
from signals import alarm


class Trip(BaseModel):
    bounds: ClassVar = (80.26, 26.425, 80.4, 26.535)
    id: str = Field(min_length=1, max_length=100)
    route: str = Field(min_length=1, max_length=100)
    name: str = Field(max_length=180)
    stops: list[tuple[str, str, float, float, int]] = Field(
        min_length=2, max_length=300
    )
    shape: list[tuple[float, float]] = Field(max_length=5000)

    @model_validator(mode="after")
    def check(self):
        west, south, east, north = self.bounds
        if len(self.shape) < 2 or any(
            not (west <= x <= east and south <= y <= north)
            for x, y in self.shape + [(s[2], s[3]) for s in self.stops]
        ):
            raise ValueError("Outside service area")
        if any(a[4] > b[4] for a, b in zip(self.stops, self.stops[1:])):
            raise ValueError("Unordered stops")
        return self


class Bus(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    trip: str = Field(max_length=100)
    at: int = Field(gt=0)
    x: float = Field(ge=80.26, le=80.4)
    y: float = Field(ge=26.425, le=26.535)
    speed: float = Field(ge=0, le=55)
    delay: int | None = Field(None, ge=-86400, le=86400)
    skipped: list[str] = Field(default_factory=list, max_length=300)


class Feed(BaseModel):
    trips: list[Trip] = Field(max_length=300)
    buses: list[Bus] = Field(max_length=300)
    notices: list[str] = Field(max_length=80)

    @model_validator(mode="after")
    def validate_ids(self):
        ids = {t.id for t in self.trips}
        if (
            (not ids and not self.notices)
            or len(ids) != len(self.trips)
            or len({b.id for b in self.buses}) != len(self.buses)
            or any(b.trip not in ids for b in self.buses)
        ):
            raise ValueError("Invalid feed references")
        return self


class KochiTrip(Trip):
    bounds: ClassVar = (76.20, 9.85, 76.50, 10.20)


class KochiFeed(Feed):
    trips: list[KochiTrip] = Field(min_length=1, max_length=300)


def import_gtfs(data, day, rt=None, *, city="Kanpur"):
    if city not in {"Kanpur", "Kochi"} or (city == "Kochi" and rt is not None):
        raise ValueError("Unsupported feed")
    trip_type, feed_type = (Trip, Feed) if city == "Kanpur" else (KochiTrip, KochiFeed)
    z = zipfile.ZipFile(io.BytesIO(data))
    if sum(f.file_size for f in z.infolist()) > 80000000:
        raise ValueError("Large archive")

    def read(file):
        if file + ".txt" not in z.namelist():
            return []
        return list(
            csv.DictReader(io.StringIO(z.read(file + ".txt").decode("utf-8-sig")))
        )

    start = int(
        datetime.datetime.strptime(day, "%Y%m%d")
        .replace(tzinfo=datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
        .timestamp()
    )
    weekday = datetime.date.fromisoformat(day).strftime("%A").lower()
    service = {
        r["service_id"]
        for r in read("calendar")
        if r["start_date"] <= day <= r["end_date"] and r[weekday] == "1"
    }
    for r in read("calendar_dates"):
        if r["date"] == day:
            (service.add if r["exception_type"] == "1" else service.discard)(
                r["service_id"]
            )
    stops = {s["stop_id"]: s for s in read("stops")}
    routes = {
        r["route_id"]: r.get("route_short_name") or r["route_long_name"]
        for r in read("routes")
    }
    shapes = defaultdict(list)
    schedule = defaultdict(list)
    for r in read("shapes"):
        shapes[r["shape_id"]].append(
            (
                int(r["shape_pt_sequence"]),
                float(r["shape_pt_lon"]),
                float(r["shape_pt_lat"]),
            )
        )
    for r in read("stop_times"):
        s = stops[r["stop_id"]]
        h, m, sec = map(int, (r.get("arrival_time") or r["departure_time"]).split(":"))
        schedule[r["trip_id"]].append(
            (
                int(r["stop_sequence"]),
                s["stop_id"],
                s["stop_name"],
                float(s["stop_lon"]),
                float(s["stop_lat"]),
                start + h * 3600 + m * 60 + sec,
            )
        )
    trips = []
    for t in read("trips"):
        if t["service_id"] not in service:
            continue
        path = [s[1:] for s in sorted(schedule[t["trip_id"]])]
        shape = [s[1:] for s in sorted(shapes[t.get("shape_id")])] or [
            s[2:4] for s in path
        ]
        trips.append(
            trip_type(
                id=t["trip_id"],
                route=t["route_id"],
                name=routes[t["route_id"]],
                stops=path,
                shape=shape,
            )
        )
    buses = []
    notices = []
    updates = {}
    if rt:
        from google.transit import gtfs_realtime_pb2 as pb

        msg = pb.FeedMessage.FromString(rt)
        if msg.header.incrementality:
            raise ValueError("Full snapshots required")
        for e in msg.entity:
            if e.HasField("trip_update"):
                u = e.trip_update
                updates[u.trip.trip_id] = u
            if e.HasField("alert"):
                notices.extend(
                    t.text[:300] for t in e.alert.header_text.translation[:1]
                )
        # A cancellation must remove the trip from the timetable and direct
        # planner even if the same snapshot still contains a vehicle position.
        cancelled = {
            key
            for key, update in updates.items()
            if update.trip.schedule_relationship == pb.TripDescriptor.CANCELED
        }
        if trips and all(trip.id in cancelled for trip in trips):
            notices = ["All scheduled trips cancelled.", *notices[:79]]
        trips = [trip for trip in trips if trip.id not in cancelled]
        for e in msg.entity:
            if e.HasField("vehicle"):
                v = e.vehicle
                trip = v.trip.trip_id
                if trip not in {t.id for t in trips}:
                    continue
                u = updates.get(trip)
                delay = None
                skipped = []
                if u is not None:
                    if u.HasField("delay"):
                        delay = u.delay
                    for s in u.stop_time_update:
                        if s.schedule_relationship == 1:
                            skipped.append(s.stop_id)
                        if delay is None and s.arrival.HasField("delay"):
                            delay = s.arrival.delay
                buses.append(
                    Bus(
                        id=v.vehicle.id or e.id,
                        trip=trip,
                        x=v.position.longitude,
                        y=v.position.latitude,
                        speed=v.position.speed,
                        at=v.timestamp or msg.header.timestamp,
                        delay=delay,
                        skipped=skipped,
                    )
                )
    return feed_type(trips=trips, buses=buses, notices=notices)


def project(p, path):
    best = (math.inf, 0)
    total = 0
    for a, b in zip(path, path[1:]):
        length = distance(a, b)
        f = max(
            0,
            min(
                1,
                (
                    (p[0] - a[0]) * (b[0] - a[0]) * 99600**2
                    + (p[1] - a[1]) * (b[1] - a[1]) * 110800**2
                )
                / max(0.001, length**2),
            ),
        )
        best = min(
            best,
            (distance(p, [x + f * (y - x) for x, y in zip(a, b)]), total + length * f),
        )
        total += length
    return best


def synthetic(t):
    trips = []
    buses = []
    for k, nodes in enumerate(
        ([21, 22, 23, 24, 25, 26, 27], [21, 14, 15, 16, 17, 18, 19, 20, 27])
    ):
        route = ["04", "12"][k]
        path = [point(i) for i in nodes]
        for j in range(2):
            age = (t + 360 * j + 75 * k) % ((len(path) - 1) * 180)
            delay = 360 if not k and j else 0
            name = route + "-" + str(j + 1)
            stops = [
                (
                    str(i),
                    {
                        21: "West depot",
                        24: "Central market",
                        27: "East exchange",
                        17: "North clinic",
                    }.get(i, "Junction " + str(i)),
                    *point(i),
                    t - age - delay + a * 180,
                )
                for a, i in enumerate(nodes)
            ]
            trips.append(
                Trip(
                    id=name,
                    route=route,
                    name="Market line" if not k else "Clinic loop",
                    shape=path,
                    stops=stops,
                )
            )
            a, r = divmod(age, 180)
            x, y = [v + (w - v) * r / 180 for v, w in zip(path[a], path[a + 1])]
            buses.append(
                Bus(
                    id="BUS-" + name,
                    trip=name,
                    x=x,
                    y=y,
                    at=t,
                    speed=distance(path[a], path[a + 1]) / 180,
                    delay=delay,
                )
            )
    return Feed(
        trips=trips,
        buses=buses,
        notices=["Practice service only. No official timetable."],
    )


def match(trip, b, t):
    offset, pos = project([b.x, b.y], trip.shape)
    times = [(project(s[2:4], trip.shape)[1], s) for s in trip.stops]
    target = next(
        (i for i, (d, s) in enumerate(times) if d >= pos and s[0] not in b.skipped),
        len(times) - 1,
    )
    d, s = times[target]
    prev, ps = times[max(0, target - 1)]
    expected = s[4] - (s[4] - ps[4]) * max(0, d - pos) / max(1, d - prev)
    delay = b.delay if b.delay is not None else round(b.at - expected)
    age = max(0, t - b.at)
    speed = b.speed if b.speed >= 1 else 5
    stale = age > 90
    arrivals = (
        [
            dict(
                stop=z[0],
                seconds=max(
                    0,
                    round(0.7 * (m - pos) / speed + 0.3 * (z[4] + delay - b.at) - age),
                ),
            )
            for m, z in times
            if m >= pos and z[0] not in b.skipped
        ]
        if not stale and offset < 300
        else []
    )
    return dict(
        **b.model_dump(exclude={"delay"}),
        route=trip.route,
        delay=delay,
        age=age,
        stale=stale,
        metres=round(pos),
        offset=round(offset),
        arrivals=arrivals,
        uncertainty=round(age + 30 + offset / 5 + (90 if b.speed < 1 else 0)),
        headway=None,
    )


def detour(g, shape):
    nodes = [snap(dict(x=x, y=y)) for x, y in shape]
    if all(a == b or g.has_edge(a, b) for a, b in zip(nodes, nodes[1:])):
        return None
    try:
        path = nx.shortest_path(g, nodes[0], nodes[-1], weight="d")
        delta = nx.path_weight(g, path, "d") - sum(
            distance(x, y) for x, y in zip(shape, shape[1:])
        )
        return dict(line=list(map(point, path)), extra=max(0, round(delta / 300, 1)))
    except nx.NetworkXNoPath:
        return dict(line=[], extra=None)


def board(q, t=None, *, demo=False):
    t = t or int(time.time())
    stored = q("select * from transit_feeds where id='schedule'") if q else []
    if not stored and not demo:
        return dict(
            routes={},
            journeys=[],
            vehicles=[],
            stops=[],
            notices=[],
            origin="No feed",
            at=t,
            importedAt=None,
        )
    feed = Feed.model_validate_json(stored[0]["payload"]) if stored else synthetic(t)
    trips = {r.id: r for r in feed.trips}
    vehicles = [match(trips[b.trip], b, t) for b in feed.buses]
    routes = {}
    stops = {}
    running = {v["trip"]: v for v in vehicles if not v["stale"] and v["offset"] < 300}
    for r in feed.trips:
        routes.setdefault(
            r.route, dict(name=r.name, shape=r.shape, stops=[s[0] for s in r.stops])
        )
        for i, n, x, y, at in r.stops:
            stop = stops.setdefault(
                i, dict(id=i, name=n, x=x, y=y, routes=[], times=[])
            )
            if r.route not in stop["routes"]:
                stop["routes"].append(r.route)
            if at >= t and i not in running.get(r.id, {}).get("skipped", []):
                stop["times"].append([r.route, at])
    for rid in routes:
        fleet = sorted(
            (b for b in vehicles if b["route"] == rid and not b["stale"]),
            key=lambda b: b["metres"],
        )
        for a, b in zip(fleet, fleet[1:]):
            a["headway"] = round((b["metres"] - a["metres"]) / max(1, a["speed"]))
    for stop in stops.values():
        stop["times"].sort(key=lambda entry: entry[1])
    # Use complete trips, not a merged line. Only the synthetic fleet repeats.
    journeys = []
    for r in feed.trips:
        vehicle = running.get(r.id, {})
        trip_times = [
            (p[0], p[4] + vehicle.get("delay", 0))
            for p in r.stops
            if p[0] not in vehicle.get("skipped", [])
        ]
        journeys.append(dict(route=r.route, stops=trip_times))
        if not stored:
            period = (len(r.stops) - 1) * 180
            journeys.append(
                dict(route=r.route, stops=[(k, at + period) for k, at in trip_times])
            )
    return dict(
        routes=routes,
        journeys=journeys,
        vehicles=vehicles,
        stops=list(stops.values()),
        notices=feed.notices,
        origin="Authorized feed" if stored else "Simulated",
        importedAt=stored[0]["at"] // 1000000 if stored else None,
        at=t,
    )


def record(q, data):
    for b in data["vehicles"]:
        q(
            "insert into transit_vehicle_positions values(?,?,?,?,?) on conflict(id,at) do nothing",
            b["id"],
            b["at"],
            b["route"],
            data["origin"],
            json.dumps(b),
        )
        if not b["stale"] and (b["delay"] >= 300 or b["offset"] > 300):
            alarm(
                q,
                "Route deviation" if b["offset"] > 300 else "Bus delayed",
                "Network",
                b["id"],
                data["origin"],
            )
    q("delete from transit_vehicle_positions where at<?", data["at"] - 86400)


def disruption(q, scenario, rows, save=False, *, demo=False):
    g, state = model(scenario, rows, False)
    changes = {}
    for rid, r in board(q, demo=demo)["routes"].items():
        change = detour(g, r["shape"])
        if change:
            changes[rid] = change
            if save:
                alarm(q, "Modeled bus disruption", "Network", rid, "Modeled", "High")
    if save and state["risk"]["Waterlogging"] >= 60:
        alarm(q, "Waterlogging risk", "Network", "Rainfall", "Modeled", "High")
    return dict(
        changes=changes, risk=state["risk"], closed=state["closed"], rain=scenario.rain
    )
