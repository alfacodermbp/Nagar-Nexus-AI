from test_operations import users as users, send
from test_api import client, main
from unittest.mock import patch
import sky, can_model, base64
from pathlib import Path


def test_clock_lifecycle(users):
    c, o, w, a = users

    def change(action):
        return send(o, "drones/control", dict(action=action))

    for user in (c, w):
        send(user, "drones/control", dict(action="start"), 403)
    t = main.now()
    with patch.object(sky, "now", return_value=t) as mock:
        initial = change("start")
        assert change("start") == initial
        mock.return_value += 6 * sky.SECOND
        # No simulation POSTs. The persisted clock survives a new HTTP client.
        from fastapi.testclient import TestClient

        with TestClient(main.app) as fresh:
            r = fresh.get("/api/v1/drones", headers=a).json()
            assert r["simulation"]["index"] == initial["index"] + 6
            assert len({x["at"] for x in r["history"]}) == 7
        paused = change("pause")
        mock.return_value += 15 * sky.SECOND
        assert send(o, "drones")["simulation"] == paused
        assert change("resume")["state"] == "Running"
        assert change("stop")["state"] == "Stopped"
        assert change("reset")["index"] == 0
        assert not send(o, "drones")["history"]


def test_review_pipeline(users):
    c, o, w, a = users
    send(o, "drones/control", {"action": "start"})
    setup = dict(source="Replay", device="SIM-01", cid="KN-201")
    send(c, "sky/start", setup, 403)
    send(w, "sky/status", status=403)
    send(o, "sky/start", dict(setup, url="rtsp://untrusted"), 422)
    with patch.object(can_model, "weights", side_effect=FileNotFoundError):
        send(o, "sky/start", setup, 503)
    key = send(o, "sky/start", setup)["id"]
    path = "sky/" + key + "/frame"
    t = main.now()
    image = (
        "data:image/jpeg;base64,"
        + base64.b64encode(Path(__file__).with_name("sky.jpg").read_bytes()).decode()
    )
    send(o, path, dict(image="data:image/jpeg;base64,AA", captured=t), 422)
    send(a, path, dict(image=image, captured=t), 404)
    results = [
        send(o, path, dict(image=image, captured=t + i * 1000000)) for i in range(6)
    ]
    send(o, path, dict(image=image, captured=t), 409)
    assert [bool(r["finding"]) for r in results] == [
        False,
        False,
        True,
        False,
        False,
        False,
    ]
    assert len({r["objects"][0]["id"] for r in results}) == 1
    r = send(a, "sky/status")
    assert len(r["findings"]) == 1
    assert len(send(o, "sky/status")["samples"]) == 6
    f = r["findings"][0]
    assert f["alert"] in client.get("alerts/stream", headers=a).text
    path = "sky/evidence/" + f["id"]
    send(c, path, status=403)
    assert send(a, path)["url"].startswith("data:image/jpeg")
    review = "sky/review/" + f["id"] + "/Approved"
    send(a, review, {})
    send(o, review, {}, 409)
    assert (
        "before"
        in next(x for x in send(c, "complaints")["cases"] if x["id"] == "KN-201")[
            "photos"
        ]
    )
    send(o, "sky/" + key + "/stop", {})
    send(o, "sky/" + key + "/frame", dict(image=image, captured=t + 7000000), 409)


def test_civic_review_requires_consent_staff_and_valid_frame(users):
    c, o, w, _ = users
    image = (
        "data:image/jpeg;base64,"
        + base64.b64encode(Path(__file__).with_name("sky.jpg").read_bytes()).decode()
    )
    b = dict(image=image, consent=True, captured=main.now())
    send(c, "sky/scan", b, 403)
    send(w, "sky/scan", b, 403)
    send(o, "sky/scan", dict(b, consent=False), 422)
    send(o, "sky/scan", dict(b, image="invalid"), 422)
    send(o, "sky/scan", dict(b, captured=1), 422)
    with patch("vision.generate", return_value=None):
        assert send(o, "sky/scan", b)["issue"] == "Unavailable"
    for issue in (
        "Waterlogging",
        "Garbage pile",
        "Blocked drain",
        "Overflowing bin",
        "Clear",
        "Uncertain",
        "Clear",
    ):
        with patch(
            "vision.generate", return_value={"issue": issue, "visible": "Sample"}
        ):
            assert send(o, "sky/scan", b)["issue"] == issue
    send(o, "sky/scan", b, 429)
    assert send(o, "sky/status")["findings"] == []


def test_waste_gate_and_evidence(users):
    c, o, w, a = users
    img = (
        "data:image/jpeg;base64,"
        + base64.b64encode(Path(__file__).with_name("sky.jpg").read_bytes()).decode()
    )
    sample = dict(captured=main.now(), consent=True, image=img)
    scene = dict(
        issue="Discarded litter",
        material="Metal",
        visible="Check can",
        objects=[dict(label="Person", bounds=[0, 0, 1000, 1000])],
    )
    with patch("vision.generate", return_value=scene.copy()):
        assert send(o, "sky/scan", sample)["issue"] == "Uncertain"
    scene["objects"].append(dict(label="Waste", bounds=[50, 50, 900, 900]))
    with patch("vision.generate", return_value=scene):
        assert send(o, "sky/scan", sample)["issue"] == "Discarded litter"
    with patch("field_camera.enabled", return_value=False):
        send(o, "sky/scan", dict(sample, local=True), 503)
    capture = dict(
        source="Webcam",
        cid="KN-201",
        material="Metal",
        issue="Discarded litter",
        captured=main.now(),
        image=img,
    )
    send(c, "sky/candidate", capture, 403)
    send(w, "sky/candidate", capture, 403)
    send(o, "sky/candidate", dict(capture, issue="Person"), 422)
    send(o, "sky/candidate", dict(capture, cid="KN-000"), 403)
    key = send(o, "sky/candidate", capture)["id"]
    send(o, "sky/candidate", capture, 409)
    send(c, "sky/evidence/" + key, status=403)
    assert send(a, "sky/evidence/" + key)["url"].startswith("data:image/jpeg")
    send(a, "sky/review/" + key + "/Approved", {})
    assert (
        "before"
        in next(x for x in send(c, "complaints")["cases"] if x["id"] == "KN-201")[
            "photos"
        ]
    )


def test_hosted_model_without_torch(users):
    c, o, w, a = users
    image = (
        "data:image/jpeg;base64,"
        + base64.b64encode(Path(__file__).with_name("sky.jpg").read_bytes()).decode()
    )
    b = dict(captured=main.now(), image=image, local=True, consent=True)
    assert send(c, "sky/scan", b)["local"]
    send(c, "sky/scan", dict(b, local=False), 403)
    send(w, "sky/scan", b, 403)
    assert send(o, "sky/status")["localCamera"]
    with patch("vision.generate", side_effect=AssertionError("Cloud fallback")):
        result = send(o, "sky/scan", b)
    assert result["local"] and result["issue"] == "Uncertain"
    assert any(row["label"] == "Suspected red can" for row in result["objects"])
    assert not send(a, "sky/status")["findings"]


def test_old_fixture_is_excluded_without_hiding_real_cases():
    archived = dict(id="KN-7889DAA2", status="Resolved", description="Synthetic integration test")
    real = dict(archived, id="KN-AABBAABB")
    assert main.cases(lambda *_: [archived, real]) == [real]
    assert not main.visible({"role": "admin"}, archived)
    assert not main.historical_fixture(dict(archived, description="Real complaint"))
