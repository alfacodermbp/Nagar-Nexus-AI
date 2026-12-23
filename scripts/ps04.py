"""Authorized operator CLI. File replay and local UDP input are receive-only."""

import sys, os, time, argparse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
import sky, transit, httpx


def packets(messages, device, mission):
    state = {}
    for m in messages:
        kind = m.get_type()
        if kind == "HEARTBEAT":
            state["beat"] = time.monotonic()
        elif kind == "GPS_RAW_INT":
            state["fix_at"] = time.monotonic()
            state["gps"] = m.fix_type
        elif kind == "ATTITUDE":
            state.update(roll=m.roll, pitch=m.pitch)
        elif kind in ("SYS_STATUS", "BATTERY_STATUS") and m.battery_remaining >= 0:
            state["battery"] = m.battery_remaining
        elif kind == "GLOBAL_POSITION_INT":
            yield sky.Packet(
                device=device,
                mission=mission,
                at=sky.now(),
                x=m.lon / 1e7,
                y=m.lat / 1e7,
                altitude=m.alt / 1000,
                reference="MSL",
                speed=(m.vx**2 + m.vy**2) ** 0.5 / 100,
                heading=None if m.hdg == 65535 else m.hdg / 100,
                battery=state.get("battery"),
                heartbeat=time.monotonic() - state.get("beat", -60) < 10,
                gps=state.get("gps", 0)
                if time.monotonic() - state.get("fix_at", -60) < 5
                else 0,
                pitch=state.get("pitch"),
                roll=state.get("roll"),
            )


def fetch(name):
    url = os.environ[name]
    if not url.startswith("https://"):
        raise ValueError("Authorized HTTPS feeds only")
    with httpx.stream("GET", url, timeout=30) as r:
        r.raise_for_status()
        data = bytearray()
        for b in r.iter_bytes():
            if len(data) + len(b) > 30000000:
                raise ValueError("Large feed")
            data.extend(b)
        return bytes(data)


def main():
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env", interpolate=False)
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=["simulate", "replay", "mavlink", "gtfs"])
    p.add_argument("--origin", default="http://127.0.0.1:8000")
    p.add_argument("--device", default="SIM-01")
    p.add_argument("--mission", default="Drain-04")
    p.add_argument("--input")
    p.add_argument("--system", type=int, default=1)
    p.add_argument("--date")
    args = p.parse_args()
    if not (
        args.origin.startswith("https://") or args.origin == "http://127.0.0.1:8000"
    ):
        raise ValueError("HTTPS required")
    with httpx.Client(base_url=args.origin + "/api/v1/", timeout=45) as client:
        if args.mode == "gtfs":
            feed = transit.import_gtfs(
                fetch("GTFS_STATIC_URL"),
                args.date,
                fetch("GTFS_REALTIME_URL") if os.getenv("GTFS_REALTIME_URL") else None,
            )
            r = client.post(
                "transit/import",
                headers={"X-Feed-Key": os.environ["TRANSIT_IMPORT_KEY"]},
                json=feed.model_dump(),
            )
            print("Feed status", r.status_code)
            r.raise_for_status()
            return
        if args.mode == "simulate":
            samples = (sky.simulation(i, sky.now()) for i in range(52))
        else:
            from pymavlink import mavutil

            if args.mode == "replay" and not Path(args.input).is_file():
                raise ValueError("Select a telemetry log")
            if args.mode == "mavlink" and not args.input.startswith("udpin:127.0.0.1:"):
                raise ValueError("Use local passive UDP")
            conn = mavutil.mavlink_connection(args.input, autoreconnect=False)

            def receive():
                while True:
                    m = conn.recv_match(blocking=args.mode == "mavlink")
                    if m is None:
                        break
                    if m.get_srcSystem() == args.system:
                        yield m

            import atexit

            atexit.register(conn.close)
            samples = packets(receive(), args.device, args.mission)
        last = 0
        for packet in samples:
            if packet.at - last < 1000000:
                continue
            last = packet.at
            r = client.post(
                "drones/telemetry",
                json=packet.model_dump(),
                headers={"X-Device-Key": os.environ["SKY_DEVICE_KEY"]},
            )
            print(packet.device, r.status_code)
            r.raise_for_status()
            if args.mode != "mavlink":
                time.sleep(1.1)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        sys.exit("Check settings or feed. " + type(e).__name__)
