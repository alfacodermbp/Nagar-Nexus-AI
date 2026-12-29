"""Short-lived, server-owned demo databases. Only a session handle leaves the API."""

import base64
import hashlib
import io
import os
import secrets
import sqlite3
import tempfile
import time
import zlib
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

import sky
import transit
from fastapi import HTTPException
from fastapi.concurrency import contextmanager_in_threadpool
from fastapi.responses import JSONResponse
from PIL import Image, ImageDraw

path = ContextVar("guide_path", default="")
ttl = 5400


@contextmanager
def registry(m):
    if m.demo:
        c = sqlite3.connect(
            os.getenv("NAGAR_DB", str(m.root / "demo.db")) + ".guides.db",
            check_same_thread=False,
            timeout=15,
        )
    else:
        c = m.psycopg.connect(
            os.environ["DATABASE_URL"],
            sslmode="require",
            connect_timeout=6,
            prepare_threshold=None,
        )
    try:
        with c:
            if m.demo:
                c.execute("begin immediate")
                c.execute(
                    "create table if not exists judge_sessions(id text primary key,expires integer, body blob)"
                )
            else:
                c.execute("set local role nexus_api")
                c.execute("set local search_path=nagar")
                c.execute("set local lock_timeout='12s'")

            def query(sql, *args):
                return c.execute(sql if m.demo else sql.replace("?", "%s"), args)

            yield query
    finally:
        c.close()


def pack(file):
    if file.stat().st_size <= 8000000:
        body = zlib.compress(file.read_bytes(), 2)
        if len(body) <= 3000000:
            return body
    raise HTTPException(
        413, "Demo storage full. Use smaller photos or restart the guide."
    )


def seed(m):
    m.init()
    with m.db() as q:
        stages = [
            "Under Review",
            "Verified",
            "Assigned",
            "In Progress",
            "Completed",
            "Citizen Verification",
            "Resolved",
        ]
        for case in q("select id from complaints"):
            m.signals.intake(q, case["id"], "Web", "en", "Selected pin")
        for i, n in enumerate([3, 4, 6, 7, 2]):
            cid = f"KN-{201 + i}"
            if n >= 3:
                q("update complaints set worker='worker',vehicle=1 where id=?", cid)
            for stage in stages[:n]:
                q("update complaints set status=? where id=?", stage, cid)
                actor = (
                    "worker"
                    if stage in stages[3:5]
                    else "citizen"
                    if stage == "Resolved"
                    else "officer"
                )
                m.history(q, cid, stage, actor, "Sample workflow")
            for kind in ["before", "after"] if n >= 5 else ["before"]:
                img = Image.new("RGB", (360, 200), "#b7ded7")
                d = ImageDraw.Draw(img)
                d.rectangle((0, 115, 360, 200), "#657678")
                d.rectangle((138, 55, 222, 146), "#145d54")
                d.rectangle((132, 48, 228, 59), "#153d39")
                if kind == "before":
                    for x in (58, 98, 220, 246):
                        d.ellipse((x, 111, x + 52, 155), "#fcad80", outline="#754638")
                d.text(
                    (12, 175), "SAMPLE / " + cid + " / " + kind.upper(), fill="white"
                )
                buf = io.BytesIO()
                img.save(buf, "JPEG")
                q(
                    "insert into complaint_media values(?,?,?)",
                    cid,
                    kind,
                    base64.b64encode(buf.getvalue()).decode(),
                )
        q("insert into profiles(id,role) values('neighbour','citizen')")
        q("update complaints set owner='neighbour' where id='KN-208'")
        q("insert into shared_cases values('KN-208')")
        q("insert into asset_cases values('KN-206','DEMO-001')")
        for i in range(26):
            t = m.now() - (30 - i) * m.signals.SECOND
            sky.ingest(q, sky.simulation(i, t), "Simulated", t)
        transit.record(q, transit.board(q, demo=True))


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


def create(m):
    key = secrets.token_hex(32)
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / "demo.db"
        token = path.set(str(file))
        try:
            seed(m)
        finally:
            path.reset(token)
        body = pack(file)
    with registry(m) as q:
        if not m.demo:
            q("select pg_advisory_xact_lock(812349)")
        now = int(time.time())
        q("delete from judge_sessions where expires<=?", now)
        if q("select count(*) from judge_sessions").fetchone()[0] >= 100:
            raise HTTPException(429, "All demo slots are busy. Please try again later.")
        q("insert into judge_sessions values(?,?,?)", digest(key), now + ttl, body)
    return JSONResponse({"session": key}, headers={"Cache-Control": "no-store"})


@contextmanager
def transaction(m, key):
    with registry(m) as q, tempfile.TemporaryDirectory() as folder:
        row = q(
            "select body from judge_sessions where id=? and expires>?"
            + ("" if m.demo else " for update"),
            key,
            int(time.time()),
        ).fetchone()
        if not row:
            raise HTTPException(
                401, "Demo expired. End the guide and launch a new one."
            )
        file = Path(folder) / "demo.db"
        file.write_bytes(zlib.decompress(row[0]))
        with sqlite3.connect(file) as schema:
            schema.executescript((m.root / "operations.sql").read_text())
        schema.close()
        state = {"save": False, "delete": False}
        yield file, state
        if state["delete"]:
            q("delete from judge_sessions where id=?", key)
        else:
            if not state["save"]:
                # Roll back application writes but keep the provider attempt counter.
                with sqlite3.connect(file) as temp:
                    counter = temp.execute(
                        "select * from civic_limits where id='guide-ai'"
                    ).fetchone()
                temp.close()
                if not counter:
                    return
                file.write_bytes(zlib.decompress(row[0]))
                with sqlite3.connect(file) as original:
                    original.executescript((m.root / "operations.sql").read_text())
                    original.execute(
                        "insert or replace into civic_limits values(?,?,?)", counter
                    )
                original.close()
            body = pack(file)
            if body != row[0]:
                q("update judge_sessions set body=? where id=?", body, key)


async def dispatch(m, req, call, key):
    route = req.url.path.removeprefix("/api/v1/")
    if (
        req.headers.get("authorization") not in {"Bearer guide-" + r for r in m.roles}
        or route.startswith(("auth/", "drones/telemetry", "transit/import", "ready"))
        or (route.startswith("ivr/") and route != "ivr/simulator")
        or route == "guide"
    ):
        return JSONResponse({"detail": "Invalid demo request"}, 403)
    try:
        async with contextmanager_in_threadpool(transaction(m, digest(key))) as (
            file,
            state,
        ):
            if route == "guide/end" and req.method == "POST":
                state["delete"] = True
                return JSONResponse(True)
            token = path.set(str(file))
            try:
                response = await call(req)
                state["save"] = response.status_code < 400
                response.headers["Cache-Control"] = "private, no-store"
                return response
            finally:
                path.reset(token)
    except HTTPException as exc:
        return JSONResponse({"detail": exc.detail}, exc.status_code)


def budget(m):
    if path.get():
        with m.db() as q:
            m.signals.limit(q, "guide-ai", 10, ttl)
