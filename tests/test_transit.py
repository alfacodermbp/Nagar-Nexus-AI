"""Transit data boundaries, authorized import and freshness."""

from test_api import client
from test_operations import users, send
import time
import transit


def test_no_sample_fallback():
    empty = transit.board(lambda *_: [], 123456)
    assert empty["origin"] == "No feed"
    for key in ("routes", "stops", "vehicles", "journeys", "notices"):
        assert not empty[key]
    assert transit.board(None, 123456, demo=True)["origin"] == "Simulated"


def test_authorized_feed_import(users, monkeypatch):
    citizen, officer, *_ = users
    monkeypatch.setenv("TRANSIT_IMPORT_KEY", "temporary-test-value-long-enough-123")
    monkeypatch.setenv("TRANSIT_DATA_MODE", "authorized")
    now = int(time.time())
    trip = transit.Trip(
        id="T1",
        route="R42",
        name="Import test",
        stops=[
            ("a", "Depot", 80.30, 26.48, now),
            ("b", "Skip", 80.31, 26.48, now + 120),
            ("c", "Final", 80.32, 26.48, now + 240),
        ],
        shape=[(80.30, 26.48), (80.32, 26.48)],
    )
    bus = transit.Bus(
        id="B42", trip="T1", at=now, x=80.30, y=26.48, speed=8, skipped=["b"], delay=60
    )
    feed = transit.Feed(trips=[trip], buses=[bus], notices=[])
    headers = {"x-nagar-trial": citizen["x-nagar-trial"]}
    assert (
        client.post(
            "transit/import", headers=headers, json=feed.model_dump()
        ).status_code
        != 200
    )
    headers["x-feed-key"] = "temporary-test-value-long-enough-123"
    assert send(headers, "transit/import", feed.model_dump())["trips"] == 1
    board = send(citizen, "transit/board")
    assert board["origin"] == "Authorized feed"
    assert list(board["routes"]) == ["R42"]
    assert len(board["journeys"]) == 1
    assert board["journeys"][0]["stops"] == [["a", now + 60], ["c", now + 300]]
    assert not board["stops"][1]["times"]
    assert all(a["stop"] != "b" for a in board["vehicles"][0]["arrivals"])
    assert send(officer, "transit/history?vehicle=B42")[0]["id"] == "B42"
    stale = transit.board(
        lambda *_: [dict(payload=feed.model_dump_json(), at=now * 1000000)], now + 100
    )
    assert stale["vehicles"][0]["stale"]
    assert not stale["vehicles"][0]["arrivals"]
    assert stale["journeys"][0]["stops"][-1] == ("c", now + 240)
