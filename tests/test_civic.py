import base64
from pathlib import Path
import pytest
from test_api import auth, pic, main
from test_operations import send


@pytest.mark.parametrize("blocked", [False, True])
def test_cycle(tmp_path, monkeypatch, blocked):
    monkeypatch.setenv("NAGAR_DB", str(tmp_path / "cycle.db"))
    main.init()
    c, o, w, a = map(auth, ["citizen", "officer", "worker", "admin"])
    asset = send(c, "civic")["assets"][0]
    r = dict(
        x=asset["x"],
        y=asset["y"],
        asset=asset["id"],
        category="Blocked drain",
        description="Plastic waste over drain",
        share=True,
        request="follow-up-id",
        image=pic(),
    )
    cid = send(c, "complaints", r)["id"]
    cid2 = send(c, "complaints", dict(r, request="separate-incident"))["id"]
    other = auth("resident", "register")
    matches = send(other, "nearby", r)
    assert cid in [x["id"] for x in matches] and "description" not in matches[0]
    send(other, "community/" + cid, dict(consent=True, image=pic()))
    send(other, "community/" + cid, {}, 409)
    assert len(send(other, "civic")["following"]) == 1
    send(other, "media/" + cid + "/before", status=403)
    support = next(
        kind
        for row in send(o, "complaints")["cases"]
        if row["id"] == cid
        for kind in row["photos"]
        if kind.startswith("support")
    )
    send(c, "media/" + cid + "/" + support, status=403)
    assert send(o, "media/" + cid + "/" + support)
    send(w, "rescue", {}, 403)
    assert not send(o, "rescue", dict(budget=0))["best"]["id"]
    assert send(o, "rescue", dict(rain=85))["candidates"]

    def move(actor, s, case=cid, status=200, **kw):
        return send(
            actor, "complaints/" + case + "/status", dict(status=s, **kw), status
        )

    for case in (cid, cid2):
        move(o, "Under Review", case)
        move(o, "Verified", case)
    move(o, "Assigned", cid2, 409, worker="worker")
    move(o, "Assigned", worker="worker")
    move(w, "In Progress")
    move(w, "Completed", image=pic())
    send(c, "rain/process", dict(sample=27), 403)
    for i in range(2):
        send(o, "rain/process", dict(sample=27))

    def case():
        return next(x for x in send(o, "complaints")["cases"] if x["id"] == cid)

    assert len(case()["checks"]) == 1 and case()["supporters"] == 1
    key = case()["checks"][0]["id"]
    move(o, "Citizen Verification", status=409)
    send(c, f"rain/{key}/proof", dict(image=pic()), 403)
    send(w, f"rain/{key}/proof", dict(image=pic()), 422)
    body = (
        "data:image/jpeg;base64,"
        + base64.b64encode(Path(__file__).with_name("sky.jpg").read_bytes()).decode()
    )
    send(w, f"rain/{key}/proof", dict(image=body))
    send(w, f"rain/{key}/review", dict(verdict="Clear", note="Flow visible"), 403)
    if blocked:
        send(
            o,
            f"rain/{key}/review",
            dict(verdict="Blocked", note="Plastic blocking pipe"),
        )
        assert case()["status"] == "Reopened" and case()["priority"] == "High"
        send(
            o,
            f"rain/{key}/review",
            dict(verdict="Clear", note="Repeated decision"),
            409,
        )
        return
    send(o, f"rain/{key}/review", dict(verdict="Clear", note="Flow visible"))
    move(o, "Citizen Verification")
    move(c, "Resolved")
    assert send(c, "civic")["assets"][0]["inspection"]["state"] == "Clear"
    assert send(other, "civic")["following"][0]["status"] == "Resolved"
    slot = send(o, "complaints")["schedules"][0]
    send(c, "pickup", slot, 403)
    send(o, "pickup", slot)
    send(o, "pickup", slot, 409)
