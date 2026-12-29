"""Shared operational ledger. All times are UTC microseconds."""

import os, time, secrets, math
from collections import Counter
from statistics import median
from fastapi import HTTPException
from kanpur import distance

SECOND = 1000000
HOUR = 3600 * SECOND


def now():
    return time.time_ns() // 1000


def uid():
    return secrets.token_hex(12)


def require(ok, message="Access denied", code=403):
    if not ok:
        raise HTTPException(code, message)


def permitted(u, ward):
    return not u.get("scope") or u["scope"] == ward


def event(
    q,
    source,
    kind,
    asset,
    ward,
    origin,
    severity="Information",
    x=None,
    y=None,
    state="Recorded",
):
    key = uid()
    q(
        "insert into civic_events values(?,?,?,?,?,?,?,?,?,?,?,?)",
        key,
        source,
        kind,
        now(),
        "Kanpur",
        ward,
        x,
        y,
        asset,
        severity,
        origin,
        state,
    )
    return key


def limit(q, key, maximum, seconds=60):
    t = now()
    q("delete from civic_limits where until_at<=?", t)
    q(
        "insert into civic_limits values(?,?,1) on conflict(id) do update set n=civic_limits.n+1",
        key,
        t + seconds * SECOND,
    )
    require(
        q("select n from civic_limits where id=?", key)[0]["n"] <= maximum,
        "Try again later",
        429,
    )


def alarm(q, title, ward, asset, origin, severity="Warning"):
    t = now()
    group = "|".join([origin, title, ward, asset])
    old = q("select * from civic_alerts where grouping=?", group)
    if old:
        a = old[0]
        if t - a["seen"] < int(os.getenv("ALERT_COOLDOWN_SECONDS", "300")) * SECOND:
            return a["id"]
        if a["state"] not in ["Resolved", "Dismissed"]:
            q("update civic_alerts set total=total+1,seen=? where id=?", t, a["id"])
            return a["id"]
        q("update civic_alerts set grouping=id where id=?", a["id"])
    key = event(q, "Alert", title, asset, ward, origin, severity, state="Open")
    q(
        "insert into civic_alerts values(?,?,?,?,?,?,?,?,?,?,1,'',0)",
        key,
        group,
        title,
        ward,
        severity,
        origin,
        "Open",
        asset,
        t,
        t,
    )
    q(
        "insert into notification_outbox values(?,?,?,'Delivered',1,?)",
        key,
        key,
        "In-app",
        t,
    )
    q(
        "insert into notification_attempts values(?,?,?,?)",
        uid(),
        key,
        t,
        "In-app inbox",
    )
    return key


def intake(q, cid, channel, language, quality, ref=None, pin=None):
    q(
        "insert into case_intake(id,channel,lang,quality,deadline,ref,pin) values(?,?,?,?,?,?,?)",
        cid,
        channel,
        language,
        quality,
        now() + HOUR * int(os.getenv("SLA_HOURS", "24")),
        ref,
        pin,
    )


def change(q, cid, status, is_local):
    c = q(
        "select c.*,i.channel,i.quality,i.ref from complaints c left join case_intake i on c.id=i.id where c.id=?",
        cid,
    )[0]
    origin = (
        "Simulated"
        if is_local
        else "Provider test"
        if c["owner"].startswith("ivr:test:")
        else "Reported"
    )
    event(
        q,
        c["channel"] or "Web",
        status,
        cid,
        c["ward"],
        origin,
        x=c["x"] if not c["ref"] else None,
        y=c["y"] if not c["ref"] else None,
    )
    if status == "Submitted" and c["channel"] == "Camera" and not c["duplicate"]:
        alarm(q, "Waste report for review", c["ward"], cid, origin, "Warning")
    if status == "Submitted" and c["category"] == "Blocked drain":
        alarm(q, "Blocked drain", c["ward"], cid, origin, "High")
    if status in ("Escalated", "Disputed"):
        alarm(q, "Assignment needs review", c["ward"], cid, origin, "High")


def cluster(rows):
    # DBSCAN with min_samples=2, using a 200 m spatial hash.
    bins = {}
    groups = {}
    parent = {}

    def find(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, c in enumerate(rows):
        if c.get("ref"):
            continue
        p = (c["x"], c["y"])
        parent[i] = i
        x, y = int(p[0] * 99600 / 200), int(p[1] * 110800 / 200)
        for a in range(x - 1, x + 2):
            for b in range(y - 1, y + 2):
                for j, z in bins.get((a, b), []):
                    if distance(p, z) <= 200:
                        parent[find(i)] = find(j)
        bins.setdefault((x, y), []).append((i, p))
    for i in parent:
        groups.setdefault(find(i), []).append(rows[i])
    return [
        dict(
            count=len(g),
            ward=g[0]["ward"],
            xy=[round(sum(c[k] for c in g) / len(g), 4) for k in ("x", "y")],
        )
        for g in groups.values()
        if len(g) >= 2
    ]


def signal(q, u, days=30, ward="", local=True):
    t = now()
    rows = [
        c
        for c in q(
            "select c.*,i.channel,i.lang,i.ref,i.deadline from complaints c left join case_intake i on c.id=i.id where created>=? order by created desc",
            t - days * 24 * HOUR,
        )
        if permitted(u, c["ward"]) and (not ward or ward == c["ward"])
    ]
    ids = {c["id"]: {} for c in rows}
    for h in q(
        "select id,status,at from complaint_status_history where at>=? order by at",
        t - days * 24 * HOUR,
    ):
        if h["id"] in ids:
            d = ids[h["id"]]
            d.setdefault(h["status"], h["at"])
            if h["status"] not in ("Submitted", "Voice note"):
                d.setdefault("response", h["at"])
            if h["status"] == "Escalated":
                d["escalations"] = d.get("escalations", 0) + 1
    times = []
    first = []
    late = 0
    origin = "Simulated" if local else "Reported"
    for c in rows:
        d = ids[c["id"]]
        start = c["created"]
        if "response" in d:
            first.append(max(0, d["response"] - start) / HOUR)
        if "Resolved" in d:
            times.append(max(0, d["Resolved"] - start) / HOUR)
        if c["status"] != "Rejected" and (
            d.get("Resolved", t) > (c["deadline"] or start + 24 * HOUR)
        ):
            late += 1
            if c["status"] != "Resolved":
                alarm(
                    q,
                    "Collection overdue"
                    if c["category"] == "Missed collection"
                    else "SLA breached",
                    c["ward"],
                    c["id"],
                    "Provider test" if c["owner"].startswith("ivr:test:") else origin,
                    "High",
                )
    times.sort()
    channels = Counter(c["channel"] or "Web" for c in rows)
    jobs = [c for c in rows if c["worker"]]

    def pct(n, base=rows):
        return round(100 * n / len(base), 1) if base else None

    clusters = cluster(rows)
    for h in clusters:
        if h["count"] >= 3:
            alarm(q, "Recurring hotspot", h["ward"], str(h["xy"]), origin, "High")
    return dict(
        total=len(rows),
        channels=channels,
        wards=Counter(c["ward"] for c in rows),
        daily=Counter(
            time.strftime("%Y-%m-%d", time.gmtime(c["created"] / SECOND)) for c in rows
        ),
        ivr=pct(channels["IVR"]),
        first=round(median(first), 2) if first else None,
        median=round(median(times), 2) if times else None,
        p90=round(times[math.ceil(0.9 * len(times)) - 1], 2) if times else None,
        backlog=sum(c["status"] not in ("Resolved", "Rejected") for c in rows),
        breached=pct(late),
        reopened=pct(sum("Reopened" in d for d in ids.values())),
        duplicates=pct(sum(bool(c["duplicate"]) for c in rows)),
        completion=pct(sum("Completed" in ids[c["id"]] for c in jobs), jobs),
        confirmed=pct(
            sum(c["status"] == "Resolved" for c in rows),
            [d for d in ids.values() if "Citizen Verification" in d],
        ),
        clusters=clusters,
        escalations=sum(d.get("escalations", 0) for d in ids.values()),
    )


FLOW = {
    "Open": ["Acknowledged"],
    "Acknowledged": ["Assigned"],
    "Assigned": ["Investigated"],
    "Investigated": ["Resolved"],
    "Resolved": ["Reopened"],
    "Dismissed": ["Reopened"],
    "Reopened": ["Acknowledged"],
}


def transition(q, u, key, state, note):
    rows = q("select * from civic_alerts where id=?", key)
    require(rows and permitted(u, rows[0]["ward"]))
    a = rows[0]
    if state == "Publish":
        require(
            u["role"] == "admin"
            and a["origin"] in ("Reported", "Live")
            and a["state"] not in ("Resolved", "Dismissed")
        )
        q("update civic_alerts set public=1 where id=?", key)
    else:
        require(
            state in FLOW[a["state"]]
            or (state == "Dismissed" and a["state"] not in ("Resolved", "Dismissed")),
            "Invalid transition",
            409,
        )
        require(
            state not in ("Dismissed", "Reopened", "Assigned") or note.strip(),
            "Add a reason or assignee",
            422,
        )
        q(
            "update civic_alerts set state=?,assignee=?,public=0 where id=?",
            state,
            note if state == "Assigned" else a["assignee"],
            key,
        )
        q("update civic_events set state=? where id=?", state, key)
    q(
        "insert into alert_actions values(?,?,?,?,?,?)",
        uid(),
        key,
        u["id"],
        now(),
        state,
        note,
    )


def inbox(q, u):
    t = now()
    q(
        "update civic_alerts set severity='Critical' where state='Open' and severity='High' and at<?",
        t - int(os.getenv("ALERT_ESCALATE_MIN", "60")) * 60 * SECOND,
    )
    sub = q("select ward from notification_subscriptions where actor=?", u["id"])
    w = u.get("scope") or (sub and sub[0]["ward"]) or ""
    items = q(
        "select * from civic_alerts where (?='' or ward=?) order by seen desc limit 100",
        w,
        w,
    )
    for a in items:
        a["next"] = FLOW[a["state"]] + (
            ["Dismissed"] if a["state"] not in ("Resolved", "Dismissed") else []
        )
    return dict(
        items=items,
        ward=w,
        attempts=q(
            "select a.title,n.result,n.at from notification_attempts n join notification_outbox o on n.job=o.id join civic_alerts a on a.id=o.alert where (?='' or a.ward=?) order by n.at desc limit 15",
            w,
            w,
        ),
    )


def equitable_order(rows):
    """Rotate wards and access channels before applying the routing cap."""
    if len(rows) <= 80:
        return rows
    from collections import defaultdict, deque

    by_ward = defaultdict(lambda: defaultdict(deque))
    for c in sorted(
        rows, key=lambda c: (c["priority"] != "High", c["created"], c["id"])
    ):
        by_ward[c["ward"]]["phone" if c.get("channel") == "IVR" else "other"].append(c)
    groups = deque(deque(cs.values()) for cs in by_ward.values())
    result = []
    while groups:
        district = groups.popleft()
        queue = district.popleft()
        result.append(queue.popleft())
        if queue:
            district.append(queue)
        if district:
            groups.append(district)
    return result
