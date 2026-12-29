from test_api import main, client
import base64, io, zipfile, time, sys, hmac
from pathlib import Path
from urllib.parse import urlencode
from unittest.mock import patch
from fastapi import HTTPException
import pytest, transit, setu

root = Path(__file__).resolve().parents[1]


def test_real_feed_wire_format():
    pb = pytest.importorskip("google.transit.gtfs_realtime_pb2")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for p in (root / "datasets/transit-demo").glob("*.txt"):
            z.write(p, p.name)
    msg = pb.FeedMessage()
    msg.header.gtfs_realtime_version = "2.0"
    msg.header.timestamp = int(time.time())
    v = msg.entity.add(id="B1").vehicle
    v.trip.trip_id = "04-1"
    v.position.longitude = 80.31
    v.position.latitude = 26.48
    v.position.speed = 7
    u = msg.entity.add(id="update").trip_update
    u.trip.trip_id = "04-1"
    u.delay = 370
    u.stop_time_update.add(stop_id="24", schedule_relationship=1)
    a = msg.entity.add(id="notice").alert
    a.header_text.translation.add(text="Synthetic stop closure")
    f = transit.import_gtfs(buf.getvalue(), "20260112", msg.SerializeToString())
    assert (
        len(f.trips) == 4 and f.buses[0].delay == 370 and f.buses[0].skipped == ["24"]
    )
    assert f.notices == ["Synthetic stop closure"]
    u.trip.schedule_relationship = pb.TripDescriptor.CANCELED
    f = transit.import_gtfs(buf.getvalue(), "20260112", msg.SerializeToString())
    assert not f.buses
    assert "04-1" not in {t.id for t in f.trips}


def test_passive_mavlink():
    mav = pytest.importorskip("pymavlink.dialects.v20.common")
    sys.path.insert(0, str(root / "scripts"))
    from ps04 import packets

    msgs = [
        mav.MAVLink_heartbeat_message(2, 3, 0, 0, 4, 3),
        mav.MAVLink_gps_raw_int_message(0, 3, 0, 0, 0, 1, 1, 0, 0, 12),
        mav.MAVLink_attitude_message(0, 0.1, 0.2, 0.3, 0, 0, 0),
        mav.MAVLink_global_position_int_message(
            100, 264800000, 803300000, 30000, 15000, 300, 400, 0, 9000
        ),
    ]
    p = next(packets(msgs, "test", "demo"))
    assert (
        p.x == 80.33
        and p.y == 26.48
        and p.altitude == 30
        and p.speed == 5
        and p.heading == 90
        and p.gps == 3
        and p.heartbeat
    )


def test_webhook_dialects():
    from types import SimpleNamespace

    fake = SimpleNamespace(local_data=lambda: False, db=main.db)
    base = "https://voice.example.invalid"
    import secrets

    secret = secrets.token_urlsafe(32)
    for provider in ("twilio", "exotel"):
        sid = secrets.token_hex(16)
        with patch.dict(
            "os.environ",
            IVR_PROVIDER=provider,
            IVR_WEBHOOK_BASE_URL=base,
            TWILIO_ACCOUNT_SID="fixture",
            TWILIO_AUTH_TOKEN=secret,
            EXOTEL_WEBHOOK_PASSWORD=secret,
        ):
            for step in (0, 1, 1):
                form = dict(CallSid=sid, AccountSid="fixture")
                if step:
                    form["Digits" if provider == "twilio" else "DigitsPressed"] = "2"
                url = base + "/api/v1/ivr/" + provider + ("?step=1" if step else "")
                sig = hmac.digest(
                    secret.encode(),
                    (url + "".join(k + form[k] for k in sorted(form))).encode(),
                    "sha1",
                )
                headers = (
                    {"x-twilio-signature": base64.b64encode(sig).decode()}
                    if provider == "twilio"
                    else {
                        "authorization": "Basic "
                        + base64.b64encode(("nagar:" + secret).encode()).decode()
                    }
                )
                data = urlencode(form).encode()
                with pytest.raises(HTTPException):
                    setu.provider(fake, provider, data, {}, step)
                r = setu.provider(fake, provider, data, headers, step)
                assert b"Gather" in r.body
                if step:
                    assert b"1 report" in r.body


def test_no_session_preview():
    r = client.get("preview/transit")
    assert r.status_code == 200 and r.json()["origin"] == "Simulated"
    assert client.get("transit/history").status_code == 401
