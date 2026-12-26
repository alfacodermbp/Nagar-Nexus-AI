import time
from unittest.mock import patch
from test_api import pic
from test_operations import users, send


def test_bins_to_roads(users):
    c, o, w, a = users
    bins = send(o, "bins")
    assert len(bins) >= 3
    send(c, "bins", status=403)
    ids = []
    for x in bins[:2]:
        b = dict(asset=x["id"], fill=92, at=int(time.time()) - 15)
        send(c, "bins/sample", b, 403)
        send(o, "bins/reading", b, 403)
        r = send(o, "bins/sample", b)
        cid = r["case"]
        assert cid
        send(o, "bins/sample", b, 409)
        assert send(o, "bins/sample", dict(b, at=b["at"] + 2))["case"] == cid
        ids.append(cid)
        for stage in ("Under Review", "Verified"):
            send(o, "complaints/" + cid + "/status", dict(status=stage))
    send(w, "streets/plan", {}, 403)
    p = send(o, "streets/plan", dict(ids=ids, capacity=1))
    assert len(p["routes"]) == 2 and not p["unserved"]
    for r in p["routes"]:
        assert r["line"][0] == r["line"][-1] and len(r["stops"]) == 1
    limited = send(o, "streets/plan", dict(ids=ids, capacity=1, vehicles=1))
    assert len(limited["unserved"]) == 1
    url = "complaints/" + cid + "/status"
    send(o, url, dict(status="Assigned", worker="worker"))
    send(w, url, dict(status="In Progress"))
    send(w, url, dict(status="Completed", image=pic()))
    send(o, url, dict(status="Citizen Verification"), 409)
    close = "bins/" + cid + "/verify"
    send(o, close, {}, 409)
    with patch("fieldops.now", return_value=(int(time.time()) + 5) * 1000000):
        send(o, "bins/sample", dict(b, fill=9, at=int(time.time()) + 3))
        send(w, close, {}, 403)
        send(o, close, {})
        send(o, close, {}, 409)
    assert not next(x for x in send(o, "bins") if x["id"] == b["asset"])["job"]


def test_rain_screen(users):
    c, o, w, a = users
    send(c, "storm/brief", {"rain": 80}, 403)
    low = send(o, "storm/brief", {"rain": 0})
    high = send(o, "storm/brief", {"rain": 80})
    assert high["assets"][0]["score"] == 40 + low["assets"][0]["score"]
    assert high["assets"][0]["cases"] and isinstance(high["routes"], list)
    send(o, "storm/brief", {"rain": 400}, 422)


def test_fill_trend_and_reset():
    from fieldops import latest

    t = int(time.time()) * 1000000

    def records(*args):
        return [
            dict(state=str(n), at=t - i * 600000000, origin="Simulated")
            for i, n in enumerate(levels)
        ]

    levels = [65, 55, 45]
    assert latest(records, "DEMO-003")["eta"] == 0.3
    levels = [10, 90, 82]
    assert latest(records, "DEMO-003")["eta"] is None


def test_device_and_role_boundaries(users):
    c, o, w, a = users
    b = dict(asset="DEMO-003", fill=85, at=int(time.time()) - 301)
    send(o, "bins/sample", b, 422)
    send(o, "bins/sample", dict(b, at=int(time.time()), fill=101), 422)
    send(o, "bins/sample", dict(b, at=int(time.time()), asset="DEMO-001"), 404)
    send(o, "bins/sample", dict(b, at=int(time.time())))
    send(a, "roles/sensor:DEMO-003/admin", {}, 403)
    send(o, "streets/plan", dict(ids=["KN-404"]), 409)
    send(w, "bins", status=403)


def test_default_throttle_stays_in_force(monkeypatch):
    from test_api import main, client
    from collections import Counter

    monkeypatch.setenv("NAGAR_E2E", "1")
    with (
        patch.object(main, "hits", Counter()),
        patch.object(main.time, "time", return_value=1700000000),
    ):
        main.hits[("testclient", int(1700000000 / 60))] = 240
        assert client.get("health").status_code == 429
