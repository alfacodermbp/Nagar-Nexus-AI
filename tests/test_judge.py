import sqlite3
from unittest.mock import patch

from test_api import client, main
import guide
import kanpur
import sky
import streetplan



def test_surface_bounds():
    assert kanpur.surface(0, 0) is None
    assert 100 < kanpur.surface(80.32, 26.48)["m"] < 150
    assert kanpur.surface(80.4, 26.425)["slope"] >= 0


def test_failed_ai_keeps_only_quota():
    with patch.object(main, "hits", main.Counter()):
        key = guide.digest(client.post("guide", json={}).json()["session"])
        with guide.transaction(main, key) as (file, state):
            with sqlite3.connect(file) as conn:
                conn.execute("insert into civic_limits values('guide-ai',999,1)")
                conn.execute("insert into civic_limits values('unrelated',999,1)")
            conn.close()
        with guide.transaction(main, key) as (file, state):
            with sqlite3.connect(file) as conn:
                assert conn.execute(
                    "select id from civic_limits where until_at=999"
                ).fetchall() == [("guide-ai",)]
            conn.close()
            state["delete"] = True


def test_discard_elapsed_simulation_on_reset():
    with (
        main.db() as q,
        patch.object(sky, "now", return_value=1000000000),
        patch.object(sky, "ingest") as ingest,
    ):
        sky.clock(q, "reset")
        q("update sky_clock set state='Running', tick=1")
        assert sky.clock(q, "reset")["index"] == 0
        ingest.assert_not_called()


def test_priority_with_one_slot():
    jobs = [dict(x=80.32, y=26.48, id=p, priority=p) for p in ("Normal", "High")]
    result = streetplan.plan(streetplan.Trip(capacity=1), jobs, ["A"])
    assert result["unserved"] == ["Normal"]


def test_mandatory_ward_and_due_time():
    import pytest
    from fastapi import HTTPException

    rows = [dict(id=k, x=80.32, y=26.48, ward=k, priority="High") for k in "AB"]
    plan = streetplan.plan
    trip = streetplan.Trip
    assert plan(trip(deadlines={"A": 4}), rows, ["v"])["unserved"] == ["A"]
    assert len(plan(trip(urgent_by=5), rows, ["v"])["unserved"]) == 1
    assert not plan(trip(ward_floor=1), rows, ["v"])["unserved"]
    with pytest.raises(HTTPException, match="Ward minimum"):
        plan(trip(ward_floor=1, capacity=1), rows, ["v"])


def test_asset_audit_role_scope():
    with patch.object(main, "hits", main.Counter()):
        session = client.post("guide", json={}).json()["session"]
        for role in ["officer", "citizen", "worker"]:
            h = {"Authorization": "Bearer guide-" + role, "X-Nagar-Trial": session}
            rows = client.get("civic", headers=h).json()["assets"]
            records = [r["id"] for a in rows for r in a["records"]]
            assert ("KN-206" in records) == (role == "officer")
        client.post("guide/end", headers=h, json={})
