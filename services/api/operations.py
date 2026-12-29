"""PS04 routes. Shares the existing authentication, trial context and transactions."""

import json, os, secrets, time
from typing import Literal
from fastapi import Request, Header, Query, BackgroundTasks
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from engine import Scenario
import signals as s
from signals import require, uid, now, permitted
import transit, sky, setu, alerts, camera
from kanpur import distance


class Change(BaseModel):
    id: str = Field(max_length=64)
    state: str = Field(max_length=40)
    note: str = Field("", max_length=140)


class Action(BaseModel):
    ward: str = Field("", max_length=120)


class Step(BaseModel):
    session: str = Field(pattern="^[a-z0-9]{24,40}$")
    step: int = Field(ge=0, le=33)
    key: str = Field("", max_length=8)


class Inspection(BaseModel):
    device: str = Field(max_length=40)
    cid: str = Field(max_length=40)
    note: str = Field(min_length=4, max_length=400)
    consent: bool = False
    image: str | None = Field(None, max_length=4133400)
    source: Literal["Sky", "Field"] = "Sky"


class Approval(BaseModel):
    route: str = Field(max_length=100)
    scenario: Scenario


class Control(BaseModel):
    action: Literal["start", "pause", "resume", "stop", "reset"]


class Batch(BaseModel):
    count: int = Field(1, ge=1, le=26)


def auth_key(actual, expected):
    require(
        len(expected) >= 24
        and secrets.compare_digest(actual.encode(), expected.encode())
    )


def enqueue(q, cid, status, ward):
    if os.getenv("NAGAR_ALERT_CHANNEL") not in ("sms", "whatsapp"):
        return
    key = s.alarm(q, "Duty update · " + status, ward, cid, "Reported", "Information")
    q(
        "insert into notification_outbox values(?,?,?,'Pending',0,?) on conflict(id) do nothing",
        "desk-" + key,
        key,
        os.getenv("NAGAR_ALERT_CHANNEL"),
        now(),
    )


def deliver(m):
    if m.local_data() or os.getenv("ALERT_DELIVERY_MODE") != "consented-desk":
        return
    with m.db() as q:
        jobs = q(
            "select o.*,a.asset,a.title from notification_outbox o join civic_alerts a on a.id=o.alert where o.state='Pending' and o.due<=? and a.origin='Reported' and o.channel=? order by due limit 3",
            now(),
            os.getenv("NAGAR_ALERT_CHANNEL", "off"),
        )
        for job in jobs:
            q(
                "update notification_outbox set due=? where id=?",
                now() + 120 * s.SECOND,
                job["id"],
            )
    for job in jobs:
        result = alerts.deliver(job["asset"], job["title"].split(" · ")[-1])
        with m.db() as q:
            finish(q, job, result)


def finish(q, job, result):
    n = job["attempt"] + 1
    state = "Delivered" if result == "accepted" else ("Failed" if n >= 4 else "Pending")
    q(
        "update notification_outbox set attempt=?,state=?,due=? where id=?",
        n,
        state,
        now() + min(3600, 30 * 2**n) * s.SECOND,
        job["id"],
    )
    q(
        "insert into notification_attempts values(?,?,?,?)",
        uid(),
        job["id"],
        now(),
        result,
    )


def install(m):
    api = m.api
    User = m.User

    def officer(u):
        require(m.staff(u))

    def network(u):
        officer(u)
        require(not u.get("scope"))

    def snapshot(q, u, after):
        scope = u.get("scope", "")
        return q(
            "select * from civic_events where at>? and (?='' or ward=?) order by at desc limit 60",
            after,
            scope,
            scope,
        )

    @api.get("/alerts/stream")
    def alert_stream(u=User):
        officer(u)
        with m.db() as q:
            if m.local_data():
                sky.clock(q)
            items = s.inbox(q, u)["items"]
            active = [
                {k: a[k] for k in ("id", "title", "origin", "ward", "state", "at")}
                for a in items
                if a["state"] in ("Open", "Reopened")
            ]
        cursor = active[0]["id"] if active else "empty"
        return StreamingResponse(
            iter(
                [f"id: {cursor}\nevent: alerts\ndata: " + json.dumps(active) + "\n\n"]
            ),
            media_type="text/event-stream",
        )

    @api.get("/events/stream")
    def stream(after: int = 0, u=User):
        officer(u)
        # Short SSE connections bound serverless execution. Reconnect with the newest cursor.
        with m.db() as q:
            if m.local_data():
                sky.clock(q)
            rows = snapshot(q, u, after)
        return StreamingResponse(
            iter(["event: snapshot\ndata: " + json.dumps(rows) + "\n\n"]),
            media_type="text/event-stream",
        )

    @api.get("/events")
    def events(after: int = 0, u=User):
        officer(u)
        with m.db() as q:
            return snapshot(q, u, after)

    @api.get("/grievances/analytics")
    def analytics(days: int = Query(30, ge=1, le=365), ward: str = "", u=User):
        officer(u)
        require(not ward or permitted(u, ward))
        with m.db() as q:
            return s.signal(q, u, days, ward, m.local_data())

    @api.post("/ivr/simulator")
    def simulator(b: Step, u=User):
        require(
            m.local_data() and u["role"] == "citizen",
            "Use the isolated local citizen demo",
        )
        with m.db() as q:
            return setu.call(m, q, b.session, u["id"], b.step, b.key)

    @api.post("/ivr/{provider}")
    async def webhook(
        provider: str, request: Request, step: int = Query(0, ge=0, le=33)
    ):
        require(
            request.headers.get("content-type", "").startswith(
                "application/x-www-form-urlencoded"
            )
            and int(request.headers.get("content-length", "0")) <= 16384
        )
        return await run_in_threadpool(
            setu.provider, m, provider, await request.body(), request.headers, step
        )

    @api.post("/drones/telemetry")
    def ingest(b: sky.Packet, x_device_key: str = Header("")):
        keys = json.loads(os.getenv("SKY_DEVICES") or "{}")
        device = keys.get(b.device, {})
        auth_key(x_device_key, device.get("key", ""))
        origin = device.get("origin")
        require(
            origin in ("Live", "Replayed", "Simulated")
            and device.get("mission") == b.mission
            and (origin != "Live" or os.getenv("DRONE_TELEMETRY_MODE") == "live")
        )
        require(not b.device.startswith("SIM-") or origin == "Simulated")
        with m.db() as q:
            s.limit(q, "device-" + b.device, 65)
            return sky.ingest(q, b, origin)

    @api.post("/drones/control")
    def control(b: Control, u=User):
        network(u)
        require(m.local_data(), "Launch the isolated demo to simulate telemetry.")
        with m.db() as q:
            result = sky.clock(q, b.action)
            m.log(q, u["id"], "Simulation " + b.action)
            return result

    @api.post("/drones/simulate")
    def simulate(b: Batch, u=User):
        network(u)
        require(m.local_data())
        with m.db() as q:
            require(sky.clock(q)["state"] != "Running", "Pause the clock first", 409)
            limit = now()
            last = q(
                "select at from drone_telemetry where device='SIM-01' order by at desc limit 1"
            )
            count = q(
                "select count(*) as n from drone_telemetry where device='SIM-01'"
            )[0]["n"]
            stamps = [
                limit - i * s.SECOND
                for i in reversed(range(b.count))
                if not last or limit - i * s.SECOND >= last[0]["at"] + s.SECOND
            ]
            for i, t in enumerate(stamps):
                sky.ingest(q, sky.simulation(count + i, t), "Simulated", t)
            return dict(packets=len(stamps))

    @api.get("/drones")
    def drones(device: str = "", mission: str = "", before: int = 0, u=User):
        officer(u)
        with m.db() as q:
            simulation = sky.clock(q) if m.local_data() else None
            return dict(
                **sky.fleet(q, u, device, mission, before), simulation=simulation
            )

    @api.post("/drones/inspections")
    def inspect(b: Inspection, u=User):
        officer(u)

        def verify(q):
            rows = q("select * from complaints where id=?", b.cid)
            require(rows and m.visible(u, rows[0]))
            c = rows[0]
            require(
                c["status"]
                in (
                    "Submitted",
                    "Under Review",
                    "Verified",
                    "Reopened",
                    "Assigned",
                    "In Progress",
                ),
                "Choose an active case",
                409,
            )
            if b.source == "Field":
                return dict(
                    device="Field",
                    mission="Ground",
                    origin="Simulated" if m.local_data() else "Reported",
                )
            latest = q(
                "select payload from drone_telemetry where device=? order by at desc limit 1",
                b.device,
            )
            require(latest, "No device", 404)
            p = json.loads(latest[0]["payload"])
            require(
                permitted(u, p["ward"]) and (m.local_data() or p["origin"] == "Live")
            )
            require(
                sky.status(p, now()) == "Connected"
                and p["gps"] >= 3
                and distance([c["x"], c["y"]], [p["x"], p["y"]]) < 5000,
                "Need a current observation within 5 km",
                409,
            )
            return p

        with m.db() as q:
            p = verify(q)
            used = {
                r["kind"]
                for r in q("select kind from complaint_media where id=?", b.cid)
            }
            slot = next(
                (
                    k
                    for k in ("before", "before2", "before3", "before4")
                    if k not in used
                ),
                "",
            )
            require(slot or not b.image, "Four photos already attached", 409)
        img, _ = m.photo(b.image)
        if img and b.consent:
            m.guide.budget(m)
        ai = m.analyze([img]) if img and b.consent else None
        with m.evidence_write(b.cid, slot, img, u["id"]) as stored, m.db() as q:
            verify(q)
            if stored:
                require(
                    not q(
                        "select id from complaint_media where id=? and kind=?",
                        b.cid,
                        slot,
                    ),
                    "Photo slot taken",
                    409,
                )
                m.link_media(q, b.cid, slot, stored)
            key = uid()
            q(
                "insert into drone_inspections values(?,?,?,?,?,?,?,?,?,?)",
                key,
                p["device"],
                p["mission"],
                now(),
                b.cid,
                slot if stored else "",
                u["id"],
                b.note,
                json.dumps(ai),
                "Pending",
            )
            c = q("select ward from complaints where id=?", b.cid)[0]
            s.event(q, b.source, "Inspection pending", b.cid, c["ward"], p["origin"])
            return dict(id=key, analysis=ai)

    @api.post("/drones/inspections/{key}/approve")
    def approve(key: str, u=User):
        officer(u)
        with m.db() as q:
            r = q(
                "select i.*,c.ward from drone_inspections i join complaints c on c.id=i.cid where i.id=?",
                key,
            )
            require(r and permitted(u, r[0]["ward"]))
            require(r[0]["state"] == "Pending", "Already reviewed", 409)
            q("update drone_inspections set state='Approved' where id=?", key)
            s.event(
                q,
                "Inspection",
                "Approved",
                r[0]["cid"],
                r[0]["ward"],
                "Simulated" if m.local_data() else "Reported",
            )
            m.log(q, u["id"], "Approved inspection " + key)
            return {"approved": True}

    @api.get("/preview/transit")
    def public_transit():
        return transit.board(None, demo=True)

    @api.post("/transit/import")
    def feed(b: transit.Feed, x_feed_key: str = Header("")):
        auth_key(x_feed_key, os.getenv("TRANSIT_IMPORT_KEY", ""))
        require(os.getenv("TRANSIT_DATA_MODE") == "authorized")
        with m.db() as q:
            s.limit(q, "gtfs-import", 12)
            t = int(time.time())
            for bus in b.buses:
                require(
                    bus.at <= t + 10
                    and not q(
                        "select id from transit_vehicle_positions where id=? and at>?",
                        bus.id,
                        bus.at,
                    ),
                    "Invalid feed timestamp",
                    409,
                )
            q(
                "insert into transit_feeds values('schedule',?,?) on conflict(id) do update set at=excluded.at,payload=excluded.payload",
                now(),
                b.model_dump_json(),
            )
            transit.record(q, transit.board(q))
            return {"trips": len(b.trips)}

    @api.get("/transit/{view}")
    def timetable(
        view: Literal["routes", "stops", "vehicles", "eta", "board", "history"],
        vehicle: str = "",
        before: int = 0,
        u=User,
    ):
        with m.db() as q:
            if view == "history":
                network(u)
                return [
                    json.loads(r["payload"])
                    for r in q(
                        "select payload from transit_vehicle_positions where id=? and at<? and (?=1 or origin='Authorized feed') order by at desc limit 100",
                        vehicle,
                        before or int(time.time()) + 1,
                        int(m.local_data()),
                    )
                ]
            data = transit.board(q, demo=m.local_data())
            if view == "board":
                if m.staff(u) and not u.get("scope") and m.local_data():
                    transit.record(q, data)
                return data
            return data["vehicles" if view == "eta" else view]

    def impact(q, u, b, save):
        rows = [
            c
            for c in m.cases(q)
            if c["status"]
            not in ("Resolved", "Completed", "Rejected", "Citizen Verification")
            and m.visible(u, c)
        ]
        if b.include_sky:
            camera.scenario(q, rows)
        return transit.disruption(q, b, rows, save, demo=m.local_data())

    @api.post("/transit/disruptions")
    def disruptions(b: Scenario, u=User):
        network(u)
        with m.db() as q:
            return impact(q, u, b, True)

    @api.post("/transit/proposals")
    def proposal(b: Approval, u=User):
        network(u)
        with m.db() as q:
            change = impact(q, u, b.scenario, False)["changes"].get(b.route)
            require(change and change["line"], "No viable proposal", 409)
            key = uid()
            q(
                "insert into transit_decisions values(?,?,?,?,?,?)",
                key,
                now(),
                u["id"],
                b.route,
                json.dumps(change),
                "Modeled",
            )
            s.event(q, "Transit", "Proposal approved", b.route, "Network", "Modeled")
            return dict(id=key)

    @api.get("/alerts")
    def inbox(tasks: BackgroundTasks, u=User):
        officer(u)
        with m.db() as q:
            if m.local_data():
                sky.clock(q)
            sky.fleet(q, u)
            s.signal(q, u, 30, "", m.local_data())
            if not m.local_data():
                tasks.add_task(deliver, m)
            return s.inbox(q, u)

    @api.post("/alerts/acknowledge")
    def change(b: Change, u=User):
        officer(u)
        with m.db() as q:
            s.transition(q, u, b.id, b.state, b.note)
            return {"updated": True}

    @api.post("/notifications")
    def subscribe(b: Action, u=User):
        officer(u)
        require(permitted(u, b.ward))
        with m.db() as q:
            q(
                "insert into notification_subscriptions values(?,?) on conflict(actor) do update set ward=excluded.ward",
                u["id"],
                b.ward,
            )
            return {"ward": b.ward}
