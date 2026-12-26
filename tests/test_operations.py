from test_api import client, main, pic
import os, json, pytest, io, zipfile, uuid
from unittest.mock import patch
import sky, transit, signals, operations
from engine import Scenario, model, point


@pytest.fixture
def users():
    h = {"x-nagar-trial": uuid.uuid4().hex}

    def login(role):
        r = client.post(
            "auth/login", headers=h, json={"name": role, "password": "Kanpur!2026"}
        )
        return dict(h, Authorization="Bearer " + r.json()["token"])

    with patch.object(main, "hits", main.Counter()):
        yield list(map(login, ["citizen", "officer", "worker", "admin"]))


def send(h, path, b=None, status=200):
    r = client.request("GET" if b is None else "POST", path, headers=h, json=b)
    assert r.status_code == status, (path, r.status_code, r.text[:90])
    return r.json()


def phone(h, keys, sid=None):
    sid = sid or uuid.uuid4().hex
    for step, key in enumerate([""] + keys):
        r = send(h, "ivr/simulator", dict(session=sid, step=step, key=key))
    return r


def test_connected_phone_inspection_to_resolution(users):
    c, o, w, a = users
    sid = uuid.uuid4().hex
    keys = ["2", "1", "3", "3", "1", "420519", "1"]
    r = phone(c, keys, sid)
    assert r == phone(c, keys, sid)
    ref = r["reference"]
    case = next(
        row for row in send(o, "complaints")["cases"] if row.get("channel") == "IVR"
    )
    cid = case["id"]
    assert "Zone" in case["quality"]
    assert "Cannot" in phone(c, ["2", "2", ref, "000000"])["prompt"]
    send(o, "drones/simulate", {"count": 26})
    fleet = send(o, "drones")
    assert len(fleet["history"]) == 26
    assert "Low battery" in [i["title"] for i in send(o, "alerts")["items"]]
    key = send(
        o,
        "drones/inspections",
        dict(device="SIM-01", cid=cid, note="Litter on grate", image=pic()),
    )["id"]
    url = "complaints/" + cid + "/status"
    send(o, url, {"status": "Under Review"})
    send(o, url, {"status": "Verified"}, 409)
    send(c, "drones/inspections/" + key + "/approve", {}, 403)
    send(o, "drones/inspections/" + key + "/approve", {})
    send(o, url, {"status": "Verified"})
    send(o, url, {"status": "Assigned", "worker": "worker"})
    send(w, url, {"status": "In Progress"})
    send(w, url, {"status": "Completed", "image": pic()})
    send(o, url, {"status": "Citizen Verification"})
    assert phone(c, ["2", "2", ref, "420519"])["state"] == "resolve"
    # Rain can trigger between the crew's sign-off and a resident's call.
    token = main.trial.set(c["x-nagar-trial"])
    try:
        with main.db() as q:
            q(
                "insert into rain_checks(id,cid,cleaned,threshold_mm,state) values(?,?,?,20,'Due')",
                "phone-watch",
                cid,
                main.now(),
            )
        assert (
            "Rain inspection pending"
            in phone(c, ["2", "2", ref, "420519", "1"])["prompt"]
        )
        with main.db() as q:
            q("update rain_checks set state='Clear' where id='phone-watch'")
    finally:
        main.trial.reset(token)
    phone(c, ["2", "2", ref, "420519", "1"])
    assert "Resolved" in phone(c, ["2", "2", ref, "420519"])["prompt"]
    stats = send(o, "grievances/analytics")
    assert stats["channels"]["IVR"] == 1 and stats["confirmed"] == 100
    assert stats["p90"] is not None and stats["breached"] > 0


def test_ivr_validation(users):
    c, o, *_ = users
    assert phone(c, ["1"])["lang"] == "hi-IN"
    assert phone(c, ["9", "8", "7"])["state"] == "end"
    assert phone(c, ["2", "4", "1"])["state"] == "menu"
    r = phone(c, [])
    with patch.object(main.operations.setu, "now", return_value=main.now() + 130000000):
        send(c, "ivr/simulator", dict(session=r["session"], step=1, key="1"), 410)
    send(o, "ivr/simulator", dict(session=uuid.uuid4().hex, step=0), 403)
    for provider in ("twilio", "exotel"):
        assert (
            client.post("ivr/" + provider, data={"CallSid": "fake"}).status_code == 403
        )


def test_telemetry(users):
    c, o, *_ = users
    send(c, "drones", status=403)
    p = sky.simulation(0, main.now()).model_dump()
    key = uuid.uuid4().hex
    with patch.dict(
        os.environ,
        SKY_DEVICES=json.dumps(
            {"SIM-01": {"mission": "Drain-04", "key": key, "origin": "Simulated"}}
        ),
    ):
        send({}, "drones/telemetry", p, 403)
        h = {"X-Device-Key": key}
        send(h, "drones/telemetry", {**p, "y": 99}, 422)
        recorded = send(h, "drones/telemetry", p)
        send(h, "drones/telemetry", p, 409)
        send(h, "drones/telemetry", {**p, "at": p["at"] - 1000000}, 409)
        assert sky.status(recorded, recorded["received"] + 91000000) == "Disconnected"


def test_transit_and_alerts(users):
    c, o, w, a = users
    b = send(c, "transit/board")
    assert any(j["stops"][0][1] >= b["at"] for j in b["journeys"])
    assert len(b["vehicles"]) == 4 and any(v["delay"] >= 300 for v in b["vehicles"])
    assert all(v["arrivals"] for v in b["vehicles"])
    assert any(v["headway"] for v in b["vehicles"])
    t = transit.synthetic(123456)
    assert transit.match(t.trips[0], t.buses[0], 123600)["stale"]
    g, _ = model(
        Scenario(rain=0, closed_edges=[(14, 21), (21, 22), (21, 28)]), [], False
    )
    assert transit.detour(g, [point(21), point(22)])["extra"] is None
    scenario = dict(rain=0, closed_edges=[[21, 22]])
    assert send(o, "transit/disruptions", scenario)["changes"]["04"]["extra"] > 0
    send(o, "transit/proposals", dict(route="04", scenario=scenario))
    send(c, "transit/proposals", dict(route="04", scenario=scenario), 403)
    send(o, "transit/disruptions", scenario)
    items = [x for x in send(o, "alerts")["items"] if x["asset"] == "04"]
    assert len(items) == 1
    payload = dict(id=items[0]["id"], state="Publish")
    send(a, "alerts/acknowledge", payload, 403)
    send(c, "alerts/acknowledge", payload, 403)
    for state in ["Acknowledged", "Assigned", "Investigated", "Resolved", "Reopened"]:
        send(
            o,
            "alerts/acknowledge",
            dict(id=items[0]["id"], state=state, note="Test desk"),
        )
    assert client.get("events/stream", headers=o).text.startswith("event: snapshot")


def test_import():
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        for name, rows in dict(
            routes="route_id,route_short_name\nr,40",
            trips="route_id,trip_id,service_id\nr,t,s",
            stops="stop_id,stop_name,stop_lat,stop_lon\na,One,26.48,80.31\nb,Two,26.48,80.33",
            stop_times="trip_id,stop_id,stop_sequence,arrival_time\nt,b,2,25:00:00\nt,a,1,24:30:00",
            calendar_dates="service_id,date,exception_type\ns,20260101,1",
        ).items():
            z.writestr(name + ".txt", rows)
    f = transit.import_gtfs(data.getvalue(), "20260101")
    assert f.trips[0].stops[0][0] == "a"
    assert transit.project((80.32, 26.48), f.trips[0].shape)[1] == pytest.approx(996)


def test_limits_and_retry():
    with main.db() as q:
        key = signals.alarm(q, "Test", "Zone", "mock", "Simulated")
        for i in range(4):
            operations.finish(q, {"id": key, "attempt": i}, "unavailable")
        assert (
            q("select state from notification_outbox where id=?", key)[0]["state"]
            == "Failed"
        )
    assert not main.visible({"role": "officer", "scope": "A"}, {"ward": "B"})
    assert signals.cluster([dict(x=80.31, y=26.48, ward="A")] * 3)[0]["count"] == 3


def test_routing_cap_preserves_phone_access():
    rows = [
        dict(ward="A", priority="Normal", channel="Web", created=i, id=str(i))
        for i in range(100)
    ]
    rows += [
        dict(ward=w, priority="Normal", channel="IVR", created=200, id=w)
        for w in ("A", "B")
    ]
    order = signals.equitable_order(rows)
    assert {r["id"] for r in order[:3]} == {"A", "B", "0"}
    assert len({r["id"] for r in order}) == len(rows)
