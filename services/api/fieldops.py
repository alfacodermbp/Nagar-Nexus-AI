"""Collection telemetry, street dispatch and transparent rain triage."""

import json
import os
import secrets

import civic
import transit
from engine import Scenario
from fastapi import Header
from pydantic import BaseModel, Field
from rescue import rescue
from signals import HOUR, SECOND, alarm, limit, now, permitted, require, uid
from streetplan import Trip, plan


class Sample(BaseModel):
    asset: str = Field(pattern=r"^(KN|DEMO)-[A-F0-9]{3,16}$")
    fill: int = Field(ge=0, le=100, strict=True)
    at: int = Field(gt=0, strict=True)  # Unix seconds


class Storm(BaseModel):
    rain: int = Field(ge=0, le=300, strict=True)


def latest(q, code):
    rows = q(
        "select at,state,origin from civic_events where source='Bin sensor' and asset=? order by at desc limit 8",
        code,
    )
    # Estimate only over a sustained rise. Emptying restarts the trend.
    window = []
    for r in rows:
        if window and int(r["state"]) > int(window[-1]["state"]):
            break
        window.append(r)
    eta = None
    if len(window) >= 3:
        start, end = window[-1], window[0]
        span = (end["at"] - start["at"]) / HOUR
        gain = int(end["state"]) - int(start["state"])
        if (
            span >= 0.25
            and gain >= 2
            and int(end["state"]) < 85
            and now() - end["at"] < HOUR / 4
        ):
            eta = round((85 - int(end["state"])) * span / gain, 1)
    return (
        dict(
            eta=eta,
            fill=int(rows[0]["state"]),
            at=rows[0]["at"] // SECOND,
            source=rows[0]["origin"],
        )
        if rows
        else {}
    )


def linked(q, code):
    return q(
        "select c.id,c.status,c.created from asset_cases a join complaints c on c.id=a.cid where a.asset=? and c.category in ('Overflowing bin','Missed collection') and c.status not in ('Resolved','Rejected') order by c.created desc limit 1",
        code,
    )


def ingest(m, b, sim):
    t = now()
    require(t // SECOND - 300 <= b.at <= t // SECOND + 15, "Check sensor clock", 422)
    with m.db() as q:
        assets = q(
            "select * from civic_assets where kind='Collection' and id=?", b.asset
        )
        require(assets, "Unknown collection point", 404)
        a = assets[0]
        limit(q, "bin-" + b.asset, 15)
        require(
            b.at > latest(q, b.asset).get("at", 0),
            "Reading already recorded or out of order",
            409,
        )
        source = "Simulated" if sim else "Live"
        q(
            "insert into civic_events values(?,?,?,?,?,?,?,?,?,?,?,?)",
            uid(),
            "Bin sensor",
            "Fill",
            b.at * SECOND,
            "Kanpur",
            a["ward"],
            a["x"],
            a["y"],
            b.asset,
            "High" if b.fill >= 85 else "Information",
            source,
            str(b.fill),
        )
        jobs = linked(q, b.asset)
        cid = jobs[0]["id"] if jobs else None
        if b.fill >= 85 and not cid:
            cid = "KN-" + secrets.token_hex(4).upper()
            owner = "sensor:" + b.asset
            q(
                "insert into profiles(id,role) values(?,'citizen') on conflict do nothing",
                owner,
            )
            q(
                "insert into complaints(id,owner,category,description,x,y,ward,priority,status,created) values(?,?,?,?,?,?,?,?,?,?)",
                cid,
                owner,
                "Overflowing bin",
                f"{source} · {b.asset} measured {b.fill}% full",
                a["x"],
                a["y"],
                a["ward"],
                "High",
                "Submitted",
                t,
            )
            civic.attach(q, cid, b.asset, a["x"], a["y"])
            m.signals.intake(q, cid, "Sensor", "en", "Registered bin")
            m.history(q, cid, "Submitted", owner)
            alarm(q, "Bin pickup needed", a["ward"], cid, source, "High")
        return dict(case=cid)


def risk(a, rows, mm):
    from kanpur import surface

    nearby = [r for r in rows if civic.distance(a, r) <= 350]
    open_jobs = [
        r
        for r in nearby
        if r["status"]
        not in ("Completed", "Resolved", "Rejected", "Citizen Verification")
    ]
    repeats = sum(
        any(j["state"] == "Blocked" for j in r.get("checks", [])) for r in nearby
    )
    # Screening points, not probabilities. No assigned rainfall depth per street.
    drains = sum(r["category"] == "Blocked drain" for r in open_jobs)
    waste = sum(
        r["category"]
        in (
            "Overflowing bin",
            "Illegal dumping",
            "Missed collection",
            "Road litter",
            "Waste outside home",
        )
        for r in open_jobs
    )
    factors = dict(
        rain=min(40, round(mm / 2)),
        blockage=min(30, drains * 15),
        waste=min(15, waste * 5),
        recurrence=min(15, repeats * 5),
    )
    return dict(
        id=a["id"],
        label=a["label"],
        ward=a["ward"],
        x=a["x"],
        y=a["y"],
        surface=surface(a["x"], a["y"]),
        score=sum(factors.values()),
        factors=factors,
        cases=[r["id"] for r in open_jobs],
    )


def install(m):
    api = m.api
    User = m.User

    def cases(q, u):
        rows = [c for c in m.cases(q) if m.visible(u, c)]
        civic.enrich(q, rows)
        return [c for c in rows if not c["duplicate"] or c.get("separate")]

    def fleet(q):
        return [
            v["id"] for v in q("select id from vehicles where available=1 order by id")
        ]

    @api.post("/bins/reading")
    def device(b: Sample, x_bin_key: str = Header("")):
        require(not m.local_data())
        try:
            keys = json.loads(os.getenv("BIN_DEVICE_KEYS") or "{}")
        except ValueError:
            keys = {}
        require(isinstance(keys, dict), "Device registry unavailable", 503)
        expected = keys.get(b.asset, "")
        require(
            isinstance(expected, str)
            and len(expected) >= 32
            and secrets.compare_digest(x_bin_key.encode(), expected.encode()),
            "Invalid device",
            403,
        )
        return ingest(m, b, False)

    @api.post("/bins/sample")
    def sample(b: Sample, u=User):
        require(m.local_data() and m.staff(u) and not u.get("scope"))
        return ingest(m, b, True)

    @api.get("/bins")
    def bins(u=User):
        require(m.staff(u))
        with m.db() as q:
            result = []
            for a in q(
                "select * from civic_assets where kind='Collection' order by id"
            ):
                if not permitted(u, a["ward"]):
                    continue
                jobs = linked(q, a["id"])
                result.append(
                    dict(
                        **{k: a[k] for k in ("id", "label", "ward", "x", "y")},
                        **latest(q, a["id"]),
                        job=jobs[0] if jobs else None,
                    )
                )
            return result

    @api.post("/bins/{cid}/verify")
    def verify(cid: str, u=User):
        require(m.staff(u))
        with m.db() as q:
            c = civic.allowed(q, m, u, cid)
            require(
                c["owner"].startswith("sensor:") and c["status"] == "Completed",
                "Complete the pickup first",
                409,
            )
            reading = latest(q, c["owner"][7:])
            done = q(
                "select max(at) as t from complaint_status_history where id=? and status='Completed'",
                cid,
            )[0]["t"]
            require(
                reading
                and reading["fill"] <= 25
                and reading["at"] > done // SECOND
                and 0 <= now() // SECOND - reading["at"] <= 900,
                "Need a fresh reading at or below 25% after pickup",
                409,
            )
            q("update complaints set status='Resolved' where id=?", cid)
            m.history(
                q,
                cid,
                "Resolved",
                u["id"],
                "Officer verified cleanup and sensor reading",
            )
            return True

    @api.post("/streets/plan")
    def streets(b: Trip, u=User):
        require(m.staff(u))
        with m.db() as q:
            limit(q, "streets-" + u["id"], 10)
            jobs = [
                c
                for c in cases(q, u)
                if c["status"] == "Verified"
                and c["category"]
                not in ("Road damage", "Public transit", "Other civic issue")
            ]
            jobs.sort(key=lambda c: (c["priority"] != "High", c["created"]))
            if b.ids:
                jobs = [r for r in jobs if r["id"] in b.ids]
                require(len(jobs) == len(set(b.ids)), "Refresh eligible cases", 409)
            available = fleet(q)
            workers = len(q("select id from profiles where role='worker'"))
        require(jobs, "Verify a sanitation report first", 409)
        return dict(
            **plan(b, jobs[:12], available[:workers]), deferred=max(0, len(jobs) - 12)
        )

    @api.post("/storm/brief")
    def storm(b: Storm, u=User):
        require(m.staff(u))
        with m.db() as q:
            limit(q, "storm-" + u["id"], 15)
            rows = cases(q, u)
            assets = [
                a
                for a in q("select * from civic_assets where kind='Drain'")
                if permitted(u, a["ward"])
            ]
            active = [
                r
                for r in rows
                if r["status"]
                not in ("Completed", "Resolved", "Rejected", "Citizen Verification")
            ]
            approved = {
                r["cid"]
                for r in q("select cid from drone_inspections where state='Approved'")
            }
            s = Scenario(rain=b.rain)
            s.workers = min(
                s.workers, len(q("select id from profiles where role='worker'"))
            )
            vehicles = fleet(q)
            impact = None if u.get("scope") else transit.disruption(q, s, active, demo=m.local_data())
        ranking = sorted(
            [risk(a, rows, b.rain) for a in assets], key=lambda a: -a["score"]
        )
        p = rescue(s, active, vehicles)
        return dict(
            assets=ranking,
            first=p["best"],
            inspection=next(
                (
                    {"id": j["id"], "reason": j["reason"], "gap": j["gap"]}
                    for j in p["candidates"]
                    if "No pre-storm route" in j["reason"]
                ),
                None,
            )
            if not p["best"]["id"]
            else None,
            routes=list(impact["changes"]) if impact else None,
            inspected=[r["id"] for r in rows if r["id"] in approved],
            rain=b.rain,
        )
