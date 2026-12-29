"""Disposable database only. Supabase HTTP is replaced by an in-memory fixture."""

from pathlib import Path
import os, sys, io, base64, time
from unittest.mock import patch
from uuid import uuid4
from PIL import Image
from fastapi.testclient import TestClient
import psycopg, httpx

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "scripts"))
import provision

port = int(sys.argv[1])
url = f"postgresql://postgres@127.0.0.1:{port}/postgres"
os.environ.update(
    APP_ENV="test",
    DATABASE_URL=url,
    ALLOWED_ORIGINS="http://localhost:3000",
    SUPABASE_URL="https://fixture.supabase.co",
    SUPABASE_PUBLISHABLE_KEY="sb_publishable_fixture",
    SUPABASE_SECRET_KEY="sb_secret_fixture",
    GEMINI_API_KEY="",
)
import main, evidence

connect = psycopg.connect


def local(dsn, **kw):
    assert dsn == url
    kw["sslmode"] = "disable"
    # The embedded single-client socket can take a tick to release the last session.
    # Retry only connection startup, never a statement or a transaction.
    for attempt in range(4):
        try:
            return connect(dsn, **kw)
        except psycopg.OperationalError as exc:
            if attempt == 3 or "server closed the connection unexpectedly" not in str(exc):
                raise
            time.sleep(0.1 * (attempt+1))


with local(url) as con:
    provision.apply(con)
with local(url) as con:
    provision.apply(con)
    con.execute((root / "supabase/seed/demo.sql").read_text())
    people = {
        role: str(uuid4())
        for role in ["citizen", "officer", "worker", "other", "admin"]
    }
    for role, uid in people.items():
        con.execute(
            "insert into nagar.profiles(id,role) values(%s,%s)",
            (uid, "citizen" if role == "other" else role),
        )
print("Migration runner and repeat run passed", flush=True)
objects = {}


def identity(url, headers, **kw):
    role = headers["Authorization"].split()[-1].split(".")[1]
    return httpx.Response(
        200, json={"id": people[role]}, request=httpx.Request("GET", url)
    )


def storage(method, url, headers, **kw):
    assert headers["apikey"] == "sb_publishable_fixture" and headers[
        "Authorization"
    ].startswith("Bearer test.")
    path = url.split("/storage/v1/")[1]
    response = {}
    if path.startswith("object/sign/"):
        obj = path.removeprefix("object/sign/")
        assert obj in objects and kw["json"]["expiresIn"] == 60
        response = {"signedURL": "/" + path + "?token=fixture"}
    elif path.startswith("object/"):
        assert method == "POST" and headers["Content-Type"] == "image/jpeg"
        objects[path[7:]] = kw["content"]
    else:
        raise AssertionError("unhandled storage request")
    return httpx.Response(200, json=response, request=httpx.Request(method, url))


stream = io.BytesIO()
Image.new("RGB", (32, 32), "white").save(stream, "PNG")
photo = "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode()
with (
    patch.object(psycopg, "connect", side_effect=local),
    patch.object(httpx, "get", side_effect=identity),
    patch.object(httpx, "request", side_effect=storage),
    TestClient(main.app) as client,
):

    def call(role, path, payload=None, expected=200):
        r = client.request(
            "GET" if payload is None else "POST",
            "/api/v1/" + path,
            headers={"Authorization": f"Bearer test.{role}.token"},
            json=payload,
        )
        assert r.status_code == expected, (role, path, r.status_code, r.text[:100])
        return r.json()

    assert client.post("/api/v1/guide").status_code==403
    assert client.get("/api/v1/complaints",headers={"Authorization":"Bearer guide-admin","X-Nagar-Trial":"a"*64}).status_code==403
    call("citizen","drones",expected=403)
    call("worker","alerts",expected=403)
    for account in ("citizen","worker","admin","officer"):
        assert call(account,"complaints")["user"]["role"]==account
    cid = call(
        "citizen",
        "complaints",
        dict(
            x=80.32,
            y=26.475,
            category="Road litter",
            description="Test report",
            channel="Camera",
            image=photo,
            images=[photo, photo, photo],
            request="test-postgres",
        ),
    )["id"]
    assert len(call("officer", "complaints")["cases"]) == 1
    call("other", "media/" + cid + "/before", expected=403)
    call("officer", "simulation/run", {})
    for role, status in [
        ("officer", "Under Review"),
        ("officer", "Verified"),
        ("officer", "Assigned"),
        ("worker", "In Progress"),
        ("worker", "Completed"),
        ("officer", "Citizen Verification"),
        ("citizen", "Resolved"),
    ]:
        call(
            role,
            "complaints/" + cid + "/status",
            dict(
                status=status,
                worker=people["worker"],
                image=photo if status == "Completed" else None,
            ),
        )
    assert call("officer", "grievances/analytics")["total"] == 1
    assert call("officer", "transit/board")["origin"] == "No feed"
    assert call("officer", "drones")["devices"] == []
    call("officer", "transit/disruptions", {"rain": 60})
    alerts = call("officer", "alerts")["items"]
    assert any(a["title"] == "Waste report for review" for a in alerts)
    assert not any("Transit" in a["title"] for a in alerts)
    call("citizen", "alerts", expected=403)
    assert len(objects) == 5
    for kind in ["before", "before2", "before3", "before4", "after"]:
        assert call("citizen", "media/" + cid + "/" + kind)[0]["expiresIn"] == 60
    assert call("admin", "complaints")["cases"][0]["status"] == "Resolved"
    import json
    asset=call("admin","assets",dict(label="Market test",kind="Collection",x=80.32,y=26.48))["id"]
    b=dict(asset=asset,fill=91,at=int(time.time()))
    call("officer","bins/sample",b,403)
    key=uuid4().hex
    with patch.dict(os.environ,BIN_DEVICE_KEYS=json.dumps({asset:key})):
        assert client.post("/api/v1/bins/reading",json=b).status_code==403
        ok=client.post("/api/v1/bins/reading",json=b,headers={"X-Bin-Key":key})
        assert ok.status_code==200
        assert any(a["title"] == "Bin pickup needed" for a in call("officer","alerts")["items"])
        assert call("officer","bins")[0]["job"]["id"]==ok.json()["case"]
        assert client.post("/api/v1/bins/reading",json=b,headers={"X-Bin-Key":key}).status_code==409
print("PostgreSQL and API workflow passed with simulated Auth and Storage HTTP")
