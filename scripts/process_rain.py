"""Hourly task runner. Configure the host scheduler with the server environment."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
import main

if __name__ == "__main__":
    if main.mode != "production":
        raise SystemExit("Requires hosted mode")
    import time

    def record(state):
        with main.db() as q:
            main.signals.event(
                q,
                "Scheduler",
                "Rain checks",
                "Hourly",
                "Kanpur",
                "Open-Meteo",
                state=state,
            )

    for attempt in range(3):
        try:
            record("Started")
            source = main.civic.monitor(main)["source"]
            record("Completed")
            print(source)
            break
        except Exception:
            try:
                record("Failed")
            except Exception:
                print("Job status storage unavailable")
            if attempt == 2:
                raise SystemExit("Rain checks unavailable") from None
            time.sleep(15 * (2**attempt))
