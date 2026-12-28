"""Read-only Kanpur inspection telemetry. No command uplink."""

import json
import math
import os
from typing import Literal

from kanpur import distance, ward
from pydantic import BaseModel, Field
from signals import SECOND, alarm, event, now, permitted, require


class Packet(BaseModel, extra="forbid", allow_inf_nan=False):
    device: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    mission: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    at: int = Field(gt=0)
    x: float = Field(ge=80.26, le=80.40)
    y: float = Field(ge=26.425, le=26.535)
    altitude: float = Field(ge=-500, le=10000)
    reference: Literal["MSL", "Relative"]
    speed: float = Field(ge=0, le=150)
    heading: float | None = Field(None, ge=0, lt=360)
    battery: int | None = Field(None, ge=0, le=100)
    gps: int = Field(ge=0, le=8)
    heartbeat: bool = True
    roll: float | None = None
    pitch: float | None = None


def simulation(index, at):
    a = index * math.pi / 12
    return Packet(
        device="SIM-01",
        mission="Drain-04",
        at=at,
        x=80.33 + 0.0016 * math.cos(a),
        y=26.48 + 0.0009 * math.sin(a),
        altitude=30 + 7 * math.cos(2 * a),
        speed=4 + 2 * math.sin(a),
        battery=max(12, 92 - index % 26 * 3),
        heading=(90 - index * 15) % 360,
        reference="Relative",
        gps=2 if index % 26 == 15 else 3,
    )


def status(p, t):
    age = (t - min(p["received"], p.get("at", p["received"]))) / SECOND
    return (
        "Disconnected"
        if age > 90 or not p["heartbeat"]
        else "Stale"
        if age > 30
        else "Connected"
    )


def zone(p):
    center = json.loads(os.getenv("SKY_SIM_ZONE", "[80.3316,26.48,65]"))
    return distance([p.x, p.y], center) < center[2]


def ingest(q, p, origin, t=None):
    t = t or now()
    require(-5 * SECOND <= t - p.at <= 180 * SECOND, "Packet outside time window", 422)
    last = q(
        "select payload from drone_telemetry where device=? order by at desc limit 1",
        p.device,
    )
    old = json.loads(last[0]["payload"]) if last else None
    if old:
        require(
            old["origin"] == origin and p.at > old["at"],
            "Duplicate or out-of-order packet",
            409,
        )
        require(p.at - old["at"] >= SECOND, "Sample at 1 Hz or less", 429)
    w = ward(p.x, p.y)
    flags = []
    if p.gps < 3:
        flags.append("Invalid GPS")
    if not p.heartbeat:
        flags.append("Telemetry loss")
    threshold = int(os.getenv("SKY_LOW_BATTERY", "20"))
    low = p.battery is not None and p.battery <= (
        threshold + 4 if old and old["low"] else threshold
    )
    if low and (not old or not old["low"]):
        flags.append("Low battery")
    if p.speed > 35 or (
        old
        and distance([p.x, p.y], [old["x"], old["y"]]) * SECOND / (p.at - old["at"])
        > 55
    ):
        flags.append("Position anomaly")
    if origin == "Simulated" and zone(p) and (not old or not old["inside"]):
        flags.append("Simulated zone entry")
    data = dict(
        **p.model_dump(),
        received=t,
        origin=origin,
        ward=w,
        low=low,
        flags=flags,
        inside=origin == "Simulated" and zone(p),
    )
    q(
        "insert into drone_telemetry values(?,?,?,?,?,?,?,?,?)",
        p.device,
        p.mission,
        p.at,
        t,
        origin,
        p.x,
        p.y,
        p.battery,
        json.dumps(data),
    )
    for flag in flags:
        alarm(
            q,
            flag,
            w,
            p.device,
            origin,
            "High" if flag in ("Low battery", "Telemetry loss") else "Warning",
        )
    if not old or old["mission"] != p.mission:
        event(q, "Sky", "Mission started", p.device, w, origin, x=p.x, y=p.y)
    q(
        "delete from drone_telemetry where at<? or (at<? and cast(at/1000000 as bigint)<>30*cast(at/30000000 as bigint))",
        t - 86400 * SECOND,
        t - 1800 * SECOND,
    )
    return data


def fleet(q, u, device="", mission="", before=0):
    t = now()
    rows = q(
        "select d.payload from drone_telemetry d join (select device,max(at) as recent from drone_telemetry group by device) s on d.device=s.device and d.at=s.recent order by d.at desc limit 80"
    )
    devices = []
    for r in rows:
        p = json.loads(r["payload"])
        if not permitted(u, p["ward"]):
            continue
        p["status"] = status(p, t)
        if p["status"] != "Connected":
            alarm(q, "Telemetry loss", p["ward"], p["device"], p["origin"], "High")
        devices.append(p)
    if not device and devices:
        device = devices[0]["device"]
    history = [
        json.loads(r["payload"])
        for r in q(
            "select payload from drone_telemetry where device=? and (?='' or mission=?) and at<? order by at desc limit 180",
            device,
            mission,
            mission,
            before or t + 6 * SECOND,
        )
    ]
    inspections = q(
        "select i.*,c.ward from drone_inspections i join complaints c on c.id=i.cid where i.device=? order by i.at desc limit 40",
        device,
    )
    return dict(
        devices=devices,
        history=[p for p in reversed(history) if permitted(u, p["ward"])],
        inspections=[i for i in inspections if permitted(u, i["ward"])],
    )


def clock(q, action="status"):
    """Persist a single 1 Hz clock. Catch up after process sleep without duplicate packets."""
    q(
        "create table if not exists sky_clock(id integer primary key,state text,tick bigint,idx integer)"
    )
    q("insert or ignore into sky_clock values(1,'Stopped',0,0)")
    row = q("select * from sky_clock where id=1")[0]
    state, tick, index = row["state"], row["tick"], row["idx"]
    t = now()
    if state == "Running" and action != "reset":
        due = max(0, (t - tick) // SECOND)
        skip = max(0, due - 120)
        index += skip
        tick += skip * SECOND
        for _ in range(due - skip):
            tick += SECOND
            ingest(q, simulation(index, tick), "Simulated", tick)
            index += 1
    if action == "reset":
        q("delete from drone_telemetry where device='SIM-01' and origin='Simulated'")
        state, tick, index = "Stopped", 0, 0
    elif action in ("start", "resume") and state != "Running":
        require(action == "start" or state == "Paused", "Pause before resuming", 409)
        last = (
            q("select max(at) as t from drone_telemetry where device='SIM-01'")[0]["t"]
            or 0
        )
        if not index:
            index = q(
                "select count(*) as n from drone_telemetry where device='SIM-01'"
            )[0]["n"]
        state, tick = "Running", max(t, last)
        if t - last >= SECOND:
            ingest(q, simulation(index, t), "Simulated", t)
            index += 1
    elif action == "pause":
        require(state == "Running", "Start simulation first", 409)
        state = "Paused"
    elif action == "stop":
        state = "Stopped"
    if (state, tick, index) != (row["state"], row["tick"], row["idx"]):
        q("update sky_clock set state=?,tick=?,idx=? where id=1", state, tick, index)
    return dict(state=state, tick=tick, index=index)
