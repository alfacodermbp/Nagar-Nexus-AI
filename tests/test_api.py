import os, sys, tempfile, io, base64
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
temp = tempfile.TemporaryDirectory()
os.environ.update(APP_ENV="demo", NAGAR_DB=temp.name + "/test.db", GEMINI_API_KEY="")
import main, vision, engine
from fastapi.testclient import TestClient
from PIL import Image
import networkx as nx
from unittest.mock import patch

client = TestClient(main.app, base_url="http://testserver/api/v1/")


def auth(name, mode="login"):
    r = client.post("auth/" + mode, json=dict(name=name, password="Kanpur!2026"))
    return {"Authorization": "Bearer " + r.json()["token"]}


def pic():
    buf = io.BytesIO()
    Image.new("RGB", (16, 16), "green").save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def test_workflow():
    a, b, w = map(auth, ["citizen", "officer", "worker"])
    other = auth("stranger", "register")
    body = dict(
        category="Blocked drain",
        description='<script>alert("street")</script>',
        x=80.32,
        y=26.48,
        image=pic(),
        request="test-first",
        consent=True,
    )

    def send(**kw):
        return client.post("complaints", headers=a, json={**body, **kw})

    assert send(x=0).status_code == 422
    assert send(image="data:image/png;base64,AAAA").status_code == 422
    cid = send().json()["id"]
    assert send().json()["id"] == cid
    assert client.get("media/" + cid + "/before", headers=other).status_code == 403
    assert client.get("complaints", headers=other).json()["cases"] == []
    assert send(request="duplicate").json()["id"] != cid
    assert client.get("complaints", headers=b).json()["cases"][0]["duplicate"] == cid

    def move(h, s, expected=200, **kw):
        r = client.post(
            "complaints/" + cid + "/status", headers=h, json=dict(status=s, **kw)
        )
        assert r.status_code == expected, r.text

    move(a, "Under Review", 403)
    move(b, "Assigned", 409)
    move(b, "Under Review")
    move(b, "Verified")
    move(b, "Assigned", worker="worker")
    fix = dict(x=80.34, y=26.47, accuracy=15)
    url = "complaints/" + cid
    assert client.post(url + "/position", headers=a, json=fix).status_code == 403
    assert client.post(url + "/position", headers=w, json=fix).status_code == 200
    assert client.get("positions", headers=b).json()[0]["id"] == cid
    assert client.get("positions", headers=a).status_code == 403
    assert client.post(url + "/road", headers=w, json=fix).json()["km"] > 0
    assert client.post(url + "/road", headers=a, json=fix).status_code == 403
    assert client.post(url + "/stop", headers=w, json={}).is_success
    assert client.get("positions", headers=b).json() == []
    move(w, "In Progress")
    move(w, "Completed", 422)
    move(w, "Completed", image=pic())
    move(b, "Citizen Verification")
    move(other, "Resolved", 403)
    move(a, "Resolved")
    row = next(
        c for c in client.get("complaints", headers=a).json()["cases"] if c["id"] == cid
    )
    assert len(row["history"]) == 8 and len(row["photos"]) == 2
    assert any(
        s["score"] != None for s in client.get("complaints", headers=b).json()["scores"]
    )


def test_identity():
    assert client.get("complaints").status_code == 401
    assert (
        client.post(
            "auth/register", json=dict(name="evil", password="password1", role="admin")
        ).status_code
        == 422
    )
    a = auth("citizen")
    assert client.post("roles/citizen/admin", headers=a).status_code == 403
    main.sessions[("", a["Authorization"][7:])] = ("citizen", 0)
    assert client.get("complaints", headers=a).status_code == 401


def test_sim():
    res = client.post(
        "simulation/run",
        headers=auth("officer"),
        json=dict(rain=90, blockage=70, drains=95),
    ).json()
    assert len(res["before"]["closed"]) > len(res["after"]["closed"])
    assert res["after"]["km"] > 0
    assert (
        client.post(
            "simulation/run", headers=auth("officer"), json=dict(rain=301)
        ).status_code
        == 422
    )


def test_route():
    c = [dict(category="Road litter", id="a", x=80.35, y=26.48, priority="Normal")]
    s = engine.Scenario(rain=0)
    g, _ = engine.model(s, c, False)
    assert engine.solve(g, s, c)["km"] == 3.98
    assert engine.solve(nx.create_empty_copy(g), s, c)["unserved"] == ["a"]
    assert engine.solve(g, engine.Scenario(vehicles=0), c)["unserved"] == ["a"]


def test_vision():
    with (
        patch.dict(os.environ, GEMINI_API_KEY="test"),
        patch.object(vision.httpx, "post", side_effect=TimeoutError),
    ):
        assert vision.analyze("image") is None


def test_index():
    assert engine.index([1, 0, 1, 0, 1]) == 60
    assert engine.index([1, None, 0, 0, 0]) is None
    assert engine.index([1, 0, 0, 0, 0], [1] * 5) == 20


def test_resources_and_weather():
    admin = auth("admin")
    citizen = auth("citizen")
    assert client.post("vehicles/3/false", headers=citizen).status_code == 403
    assert client.post("vehicles/3/false", headers=admin).status_code == 200
    assert client.post("vehicles/3/true", headers=admin).status_code == 200
    with patch.object(main.httpx, "get", side_effect=TimeoutError):
        assert client.get("weather", headers=admin).status_code == 503
    assert client.post("logout", headers=citizen).status_code == 200
    assert client.get("complaints", headers=citizen).status_code == 401


def test_supabase_preview_isolated(monkeypatch):
    monkeypatch.setattr(main, "has_auth", True)
    monkeypatch.setattr(main, "project", "https://example.supabase.co")
    token = main.cloud_identity.set(True)
    try:
        main.init()
    finally:
        main.cloud_identity.reset(token)
    headers = {"Authorization": "Bearer mock.auth.token"}
    local = auth("admin")
    with patch.object(main.httpx, "get") as remote:
        remote.return_value.json.return_value = {
            "id": "4660367e-7095-46d7-b491-e449884def1a",
            "user_metadata": {"role": "admin"},
        }
        profile = client.get("complaints", headers=headers).json()
        assert profile["user"]["role"] == "citizen"
        assert not profile["cases"]
        assert (
            client.post(
                "auth/login",
                headers=headers,
                json={"name": "admin", "password": "Kanpur!2026"},
            ).status_code
            == 403
        )
        report = client.post(
            "complaints",
            headers=headers,
            json=dict(
                x=80.32,
                y=26.48,
                description="Preview only",
                category="Road litter",
                request="cloud-check",
            ),
        ).json()
        assert (
            client.get("complaints", headers=headers).json()["cases"][0]["id"]
            == report["id"]
        )
        assert all(
            c["id"] != report["id"]
            for c in client.get("complaints", headers=local).json()["cases"]
        )
        remote.return_value.raise_for_status.side_effect = ValueError()
        assert client.get("complaints", headers=headers).status_code == 401


def test_lab_scope_and_constraints():
    scope = {"x-nagar-trial": "a" * 32}
    r = client.post(
        "auth/login", headers=scope, json=dict(name="officer", password="Kanpur!2026")
    )
    assert r.status_code == 200
    h = {**scope, "Authorization": "Bearer " + r.json()["token"]}
    assert (
        client.get("complaints", headers={**h, "x-nagar-trial": "b" * 32}).status_code
        >= 400
    )
    assert client.post("futurelab", headers=auth("worker"), json={}).status_code == 403
    for payload in (
        {"budget": 0},
        {"vehicles": 0},
        {"budget": 3000, "rain": 55},
        {"delay": 140},
    ):
        out = client.post("futurelab", headers=h, json=payload)
        assert out.status_code == 200
        lab = out.json()
        assert lab["graph"]["edges"]
        for name, plan in lab["plans"].items():
            assert plan["cost"] <= payload.get("budget", 3000)
            assert plan["used"] <= payload.get("vehicles", 2)
            assert plan["finish"] <= 120
            assert len(set(j["id"] for j in plan["selected"])) == len(plan["selected"])
            if payload.get("rain"):
                print(
                    name,
                    len(plan["selected"]),
                    plan["cost"],
                    plan["km"],
                    plan["risk"]["Waterlogging"],
                    plan["utility"],
                )


def test_copilot():
    user = auth("worker")
    assert client.post("copilot", json={"question": "urgent"}).status_code >= 400
    a = client.post("copilot", headers=user, json={"question": "plan dispatch"}).json()
    assert "Only officers" in a["summary"]
    allowed = {r["id"] for r in client.get("complaints", headers=user).json()["cases"]}
    assert set(a["refs"]) <= allowed
    reply = client.post(
        "copilot",
        headers=auth("officer"),
        json={"question": "plan dispatch in Kakadeo", "budget": 0, "cloud": True},
    ).json()
    assert reply["ward"] == "Kakadeo" and "0 jobs" in reply["summary"]
    assert reply["provider"].startswith("Local")


def test_historical_wards_and_roads():
    import kanpur

    assert kanpur.ward(80.35, 26.47) == "Civil Lines (W59)"
    assert kanpur.ward(80.39, 26.46) == "Ward unverified"
    path = kanpur.route((80.32, 26.48), (80.34, 26.47))
    assert 2 < path["km"] < 8 and len(path["line"]) > 5
    assert len(kanpur.network()) > 10000


def test_duty_alert_is_opt_in():
    import alerts

    with (
        patch.dict(os.environ, {"NAGAR_ALERT_CHANNEL": "off"}),
        patch("alerts.httpx.post") as send,
    ):
        assert alerts.deliver("KN-201", "Assigned") == "disabled"
        send.assert_not_called()
    with (
        patch.dict(
            os.environ,
            dict(
                NAGAR_ALERT_CHANNEL="whatsapp",
                TWILIO_ACCOUNT_SID="AC" + "0" * 32,
                TWILIO_AUTH_TOKEN="fake",
                TWILIO_FROM="+12025550101",
                NAGAR_DUTY_PHONE="+12025550102",
                TWILIO_CONTENT_SID="",
            ),
        ),
        patch("alerts.httpx.post") as send,
    ):
        send.return_value.status_code = 201
        assert alerts.deliver("KN-201", "Completed") == "accepted"
        assert send.call_args.kwargs["data"]["To"] == "whatsapp:+12025550102"
    assert client.get("ready").json()["streets"] > 10000


def test_voice_consent_role_and_media_limits():
    citizen = auth("citizen")
    body = dict(text="Drain blocked", consent=True)
    draft = dict(category="Blocked drain", description="Drain blocked", confident=True)
    with patch("vision.generate", return_value=draft) as model:
        assert client.post("voice", headers=auth("officer"), json=body).status_code == 403
        assert client.post("voice", headers=citizen, json=dict(text="test")).status_code == 422
        assert client.post("voice", headers=citizen, json=dict(audio=pic(), consent=True)).status_code == 422
        model.assert_not_called()
        assert client.post("voice", headers=citizen, json=body).json() == draft
        model.assert_called_once()
    invalid = dict(category="Blocked drain", description="Drain blocked", x=80.32, y=26.48, request="excess-media", images=[pic()] * 5)
    assert client.post("complaints", headers=citizen, json=invalid).status_code == 422
