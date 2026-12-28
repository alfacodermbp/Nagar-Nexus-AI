"""Ward-scoped asset, recurrence and resident workflows. Timestamps are UTC microseconds."""

import hashlib
import math
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

import httpx
import kanpur
from engine import Scenario
from pydantic import BaseModel, Field
from rescue import rescue
from signals import SECOND, alarm, limit, now, permitted, require
from vision import photo

HOUR = 3600 * SECOND
DAY = 24 * HOUR
IST = timezone(timedelta(hours=5, minutes=30))


def uid():
    return secrets.token_hex(8)


def digest(body):
    return hashlib.sha256(body.encode()).hexdigest()


def distance(a, b):
    return math.hypot((a["x"] - b["x"]) * 99000, (a["y"] - b["y"]) * 111000)


def seed(q):
    for i, (x, y, kind) in enumerate(
        [
            (80.326, 26.501, "Drain"),
            (80.36, 26.466, "Drain"),
            (80.302, 26.483, "Collection"),
            (80.347, 26.49, "Public"),
            (80.314, 26.459, "Drain"),
            (80.35, 26.47, "Collection"),
            (80.321, 26.481, "Collection"),
        ],
        1,
    ):
        code = f"DEMO-{i:03}"
        q(
            "insert into civic_assets values(?,?,?,?,?,?,?,?) on conflict do nothing",
            code,
            f"{kind} {i}",
            kind,
            x,
            y,
            kanpur.ward(x, y),
            "DEMO",
            now(),
        )


def attach(q, cid, code, x, y):
    rows = q("select * from civic_assets where id=?", code)
    require(rows and distance(rows[0], dict(x=x, y=y)) < 50, "Check the asset pin", 422)
    q("insert into asset_cases values(?,?)", cid, code)


def enrich(q, rows):
    records = {r["id"]: r for r in rows}
    if not records:
        return
    for r in q("select cid,asset from asset_cases"):
        if r["cid"] in records:
            records[r["cid"]]["asset"] = r["asset"]
    for r in q("select cid,count(*) as n from civic_support group by cid"):
        if r["cid"] in records:
            records[r["cid"]]["supporters"] = r["n"]
    for r in q(
        "select id,cid,asset,cleaned,threshold_mm,state,triggered,rain_mm,origin,proof,reviewed,note from rain_checks order by cleaned desc"
    ):
        if r["cid"] in records:
            records[r["cid"]].setdefault("checks", []).append(r)
    for r in q("select cid from separate_reports"):
        if r["cid"] in records:
            records[r["cid"]]["separate"] = True


def on_cleanup(q, c, body):
    link = q(
        "select a.* from civic_assets a join asset_cases l on l.asset=a.id where l.cid=?",
        c["id"],
    )
    if c["category"] != "Blocked drain" and not (link and link[0]["kind"] == "Drain"):
        return
    q(
        "update rain_checks set state='Superseded' where cid=? and state in ('Watching','Due','Review')",
        c["id"],
    )
    mm = max(1, min(300, float(os.getenv("RAIN_TRIGGER_MM", "20"))))
    q(
        "insert into rain_checks(id,cid,asset,cleaned,threshold_mm,state,cleanup_hash) values(?,?,?,?,?,'Watching',?)",
        uid(),
        c["id"],
        link[0]["id"] if link else None,
        now(),
        mm,
        digest(body),
    )


def assignment(q, c):
    if not c["duplicate"]:
        return
    require(
        q("select cid from separate_reports where cid=?", c["id"]),
        "Confirm that this is a separate incident before assigning",
        409,
    )


def allowed(q, m, u, cid):
    r = q("select * from complaints where id=?", cid)
    require(r and m.visible(u, r[0]), "Case unavailable", 404)
    return r[0]


def process(q):
    # Durable watch list. Use complete hours strictly after cleanup, never a daily forecast.
    for j in q(
        "select r.*,c.ward from rain_checks r join complaints c on c.id=r.cid where r.state='Watching'"
    ):
        rows = q("select * from rain_readings where at>? order by at", j["cleaned"])
        left = 0
        total = 0
        for i, e in enumerate(rows):
            total += e["mm"]
            while left < i and e["at"] - rows[left]["at"] >= DAY:
                total -= rows[left]["mm"]
                left += 1
            if total >= j["threshold_mm"]:
                q(
                    "update rain_checks set state='Due',triggered=?,rain_mm=?,origin=? where id=? and state='Watching'",
                    e["at"],
                    round(total, 2),
                    e["source"],
                    j["id"],
                )
                alarm(
                    q, "Rain inspection due", j["ward"], j["cid"], e["source"], "High"
                )
                break


def monitor(m, simulate=None):
    if simulate is not None:
        require(m.local_data(), "Test rainfall is only available in the demo", 403)
        data = [(now(), simulate, "Simulated")]
    else:
        with m.db() as q:
            last = q(
                "select max(received) as t from rain_readings where source='Open-Meteo'"
            )[0]["t"]
            if last and now() - last < 900 * SECOND:
                process(q)
                return {"source": "CACHED", "at": last}
        try:
            res = httpx.get(
                "https://api.open-meteo.com/v1/forecast",
                params=dict(
                    latitude=26.48,
                    longitude=80.33,
                    hourly="rain",
                    past_days=7,
                    forecast_days=1,
                    timeformat="unixtime",
                    timezone="UTC",
                ),
                timeout=8,
            )
            res.raise_for_status()
            info = res.json()["hourly"]
            data = [
                (int(t) * SECOND, float(mm), "Open-Meteo")
                for t, mm in zip(info["time"], info["rain"], strict=True)
                if mm is not None and 0 <= mm <= 500 and (t + 3600) * SECOND <= now()
            ]
            if not data:
                raise ValueError()
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            require(
                False, "Rain service unavailable. Existing tasks are unchanged.", 503
            )
    with m.db() as q:
        for t, mm, source in data:
            q(
                "insert into rain_readings values(?,?,?,?) on conflict(at) do nothing",
                t,
                mm,
                source,
                now(),
            )
        process(q)
        return dict(source=data[-1][2], at=data[-1][0])


class Rain(BaseModel):
    sample: float | None = Field(None, ge=0, le=300)


class Proof(BaseModel):
    image: str = Field(max_length=4133400)


class Decision(BaseModel):
    verdict: Literal["Clear", "Blocked", "Retake"]
    note: str = Field(min_length=3, max_length=300)


class Support(BaseModel):
    image: str | None = Field(None, max_length=4133400)
    consent: bool = False


class Separate(BaseModel):
    note: str = Field(min_length=5, max_length=300)


class Pickup(BaseModel):
    ward: str = Field(max_length=120)
    slot: str = Field(max_length=150)


class Nearby(BaseModel):
    category: str = Field(max_length=80)
    x: float = Field(ge=80.26, le=80.4)
    y: float = Field(ge=26.425, le=26.535)


class Asset(BaseModel):
    label: str = Field(min_length=3, max_length=80)
    kind: Literal["Drain", "Collection", "Public"]
    x: float = Field(ge=80.26, le=80.4)
    y: float = Field(ge=26.425, le=26.535)


def install(m):
    api = m.api
    User = m.User

    @api.get("/civic")
    def directory(u=User):
        with m.db() as q:
            assets = [
                r
                for r in q("select * from civic_assets order by id")
                if permitted(u, r["ward"])
            ]
            records = {a["id"]: a for a in assets}
            for a in assets:
                a["visits"] = []
                a["reviews"] = []
                a["records"] = []
            for row in q(
                "select l.asset,c.status,c.id,c.created,c.ward from asset_cases l join complaints c on c.id=l.cid order by c.created desc"
            ):
                if row["asset"] in records:
                    a = records[row["asset"]]
                    a.setdefault("status", row["status"])
                    if m.staff(u) and m.visible(u, row):
                        a["records"].append(row)
            for row in q(
                "select l.asset,h.at from asset_cases l join complaint_status_history h on h.id=l.cid where h.status='Completed' order by h.at desc"
            ):
                if row["asset"] in records:
                    records[row["asset"]]["visits"].append(row["at"])
            for row in q(
                "select asset,state,reviewed from rain_checks where reviewed is not null order by reviewed desc"
            ):
                if row["asset"] in records:
                    records[row["asset"]].setdefault("inspection", row)
                    records[row["asset"]]["reviews"].append(row)
            notices = [
                dict(
                    title=r["title"],
                    ward=r["ward"],
                    at=r["at"],
                    state=r["state"],
                    origin=r["origin"],
                )
                for r in q(
                    "select * from civic_alerts where public=1 order by at desc limit 80"
                )
                if permitted(u, r["ward"])
            ]
            if m.staff(u):
                notices = [
                    dict(
                        title=r["title"],
                        ward=r["ward"],
                        at=r["at"],
                        state=r["state"],
                        origin=r["origin"],
                    )
                    for r in m.signals.inbox(q, u)["items"]
                ]
            following = (
                q(
                    "select s.cid,c.category,c.status,c.ward from civic_support s join complaints c on c.id=s.cid where s.actor=?",
                    u["id"],
                )
                if u["role"] == "citizen"
                else []
            )
            pickups = [
                r
                for r in q(
                    "select ward,slot,at,service_day from pickup_log order by at desc limit 200"
                )
                if permitted(u, r["ward"])
            ]
            return dict(
                assets=assets,
                alerts=notices,
                following=following,
                pickups=pickups,
                source="DEMO" if m.local_data() else "LIVE",
            )

    @api.post("/assets")
    def register(b: Asset, u=User):
        require(u["role"] == "admin")
        code = ("DEMO-" if m.local_data() else "KN-") + uid().upper()
        with m.db() as q:
            limit(q, "asset-" + u["id"], 10)
            q(
                "insert into civic_assets values(?,?,?,?,?,?,?,?)",
                code,
                b.label,
                b.kind,
                b.x,
                b.y,
                kanpur.ward(b.x, b.y),
                "DEMO" if m.local_data() else "Admin verified",
                now(),
            )
            m.log(q, u["id"], "Registered " + code)
        return {"id": code}

    @api.post("/pickup")
    def pickup(b: Pickup, u=User):
        require(m.staff(u) and permitted(u, b.ward))
        day = datetime.now(IST).date().isoformat()
        with m.db() as q:
            require(
                q(
                    "select ward from collection_schedules where ward=? and slot=?",
                    b.ward,
                    b.slot if m.local_data() else "Verified:" + b.slot,
                ),
                "Unknown slot",
                404,
            )
            require(
                not q(
                    "select id from pickup_log where ward=? and slot=? and service_day=?",
                    b.ward,
                    b.slot,
                    day,
                ),
                "Already recorded today",
                409,
            )
            q(
                "insert into pickup_log values(?,?,?,?,?,?)",
                uid(),
                b.ward,
                b.slot,
                u["id"],
                now(),
                day,
            )
            m.log(q, u["id"], "Pickup recorded " + b.ward)
        return {"day": day}

    @api.post("/nearby")
    def nearby(b: Nearby, u=User):
        require(u["role"] == "citizen")
        with m.db() as q:
            limit(q, "nearby-" + u["id"], 40)
            rows = q(
                "select c.id,c.category,c.status,c.x,c.y,c.ward,c.created from complaints c join shared_cases sc on sc.cid=c.id join case_intake i on i.id=c.id where i.channel in ('Web','Voice') and c.status not in ('Rejected','Resolved') and c.created>? order by c.created desc",
                now() - 7 * DAY,
            )
            return [
                dict(
                    id=c["id"],
                    category=c["category"],
                    ward=c["ward"],
                    status=c["status"],
                )
                for c in rows
                if distance(b.model_dump(), c) < 180 and b.category == c["category"]
            ][:5]

    @api.post("/community/{cid}")
    def follow(cid: str, b: Support, u=User):
        require(u["role"] == "citizen")

        def valid(q):
            rows = q(
                "select c.owner,c.status from complaints c join shared_cases sc on sc.cid=c.id where c.id=?",
                cid,
            )
            require(
                rows
                and rows[0]["owner"] != u["id"]
                and rows[0]["status"] not in ("Rejected", "Resolved"),
                "Cannot support this report",
                409,
            )
            require(
                not q(
                    "select cid from civic_support where actor=? and cid=?",
                    u["id"],
                    cid,
                ),
                "Already following",
                409,
            )

        with m.db() as q:
            limit(q, "support-" + u["id"], 10)
            valid(q)
        require(not b.image or b.consent, "Allow evidence sharing first", 422)
        body, _ = photo(b.image)
        kind = "support" + uid()
        with m.evidence_write(cid, kind, body, u["id"]) as path, m.db() as q:
            valid(q)
            if body:
                m.link_media(q, cid, kind, path)
            q(
                "insert into civic_support values(?,?,?,?)",
                cid,
                u["id"],
                now(),
                kind if body else None,
            )
            m.log(q, u["id"], "Supported " + cid)
        return {"following": True}

    @api.post("/distinct/{cid}")
    def separate(cid: str, b: Separate, u=User):
        require(m.staff(u))
        with m.db() as q:
            c = allowed(q, m, u, cid)
            require(
                c["duplicate"] and len(b.note.strip()) >= 5,
                "Explain the distinct issue",
                422,
            )
            q(
                "insert into separate_reports values(?,?,?,?) on conflict do nothing",
                cid,
                u["id"],
                b.note,
                now(),
            )
            m.log(q, u["id"], "Distinct " + cid + " " + b.note)
        return True

    @api.post("/rain/process")
    def check_rain(b: Rain, u=User):
        require(m.staff(u) and not u.get("scope"))
        with m.db() as q:
            limit(q, "rain-" + u["id"], 6)
        return monitor(m, b.sample)

    def task(q, key, u, expected):
        rows = q("select * from rain_checks where id=?", key)
        require(rows, "Inspection unavailable", 404)
        j = rows[0]
        c = allowed(q, m, u, j["cid"])
        require(j["state"] == expected, "Inspection has changed", 409)
        return j, c

    @api.post("/rain/{key}/proof")
    def proof(key: str, b: Proof, u=User):
        require(u["role"] == "worker")
        with m.db() as q:
            j, c = task(q, key, u, "Due")
        body, _ = photo(b.image)
        require(
            body and digest(body) != j["cleanup_hash"],
            "Take a new inspection photograph",
            422,
        )
        kind = "rain" + uid()
        with m.evidence_write(j["cid"], kind, body, u["id"]) as path, m.db() as q:
            task(q, key, u, "Due")
            require(
                not q(
                    "select cid from proof_hashes where cid=? and hash=?",
                    j["cid"],
                    digest(body),
                ),
                "Photo already submitted",
                409,
            )
            q("insert into proof_hashes values(?,?)", j["cid"], digest(body))
            m.link_media(q, j["cid"], kind, path)
            q("update rain_checks set proof=?,state='Review' where id=?", kind, key)
            m.log(q, u["id"], "Inspection photo " + key)
        return True

    @api.post("/rain/{key}/review")
    def review(key: str, b: Decision, u=User):
        require(m.staff(u))
        require(len(b.note.strip()) >= 3, "Review note required", 422)
        with m.db() as q:
            j, c = task(q, key, u, "Review")
            state = "Due" if b.verdict == "Retake" else b.verdict
            q(
                "update rain_checks set state=?,reviewed=?,reviewer=?,note=? where id=?",
                state,
                now(),
                u["id"],
                b.note,
                key,
            )
            if state == "Blocked":
                q(
                    "update complaints set priority='High',status='Reopened' where id=?",
                    c["id"],
                )
                m.history(q, c["id"], "Reopened", u["id"], "After rain: " + b.note)
                alarm(
                    q,
                    "Recurring blockage",
                    c["ward"],
                    c["id"],
                    "Simulated" if m.local_data() else "Reported",
                    "High",
                )
            m.log(q, u["id"], "Rain check " + key + " " + state)
        return True

    @api.post("/rescue")
    def plan(b: Scenario, u=User):
        require(m.staff(u))
        with m.db() as q:
            limit(q, "rescue-" + u["id"], 20)
            rows = [
                c
                for c in m.cases(q)
                if m.visible(u, c)
                and c["status"]
                not in ("Rejected", "Resolved", "Completed", "Citizen Verification")
            ]
            enrich(q, rows)
            rows = [c for c in rows if not c["duplicate"] or c.get("separate")]
            fleet = [
                r["id"]
                for r in q("select id from vehicles where available=1 order by id")
            ]
            b.workers = min(
                b.workers, len(q("select id from profiles where role='worker'"))
            )
        return rescue(b, rows, fleet)
