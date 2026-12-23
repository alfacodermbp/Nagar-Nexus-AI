"""Optional continuous clock worker for an always-on host. No flight commands."""

import sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
import main, sky, guide


def update():
    if main.demo:
        with main.db() as q:
            sky.clock(q)
    with guide.registry(main) as q:
        keys = q(
            "select id from judge_sessions where expires>?", int(time.time())
        ).fetchall()
    for (key,) in keys:
        try:
            with guide.transaction(main, key) as (file, state):
                token = guide.path.set(str(file))
                try:
                    with main.db() as q:
                        state["save"] = sky.clock(q)["state"] == "Running"
                finally:
                    guide.path.reset(token)
        except Exception as e:
            print("Clock retry", type(e).__name__, flush=True)


if __name__ == "__main__":
    while True:
        start = time.monotonic()
        try:
            update()
        except Exception as e:
            print("Registry retry", type(e).__name__, flush=True)
        time.sleep(max(0.1, 1 - time.monotonic() + start))
