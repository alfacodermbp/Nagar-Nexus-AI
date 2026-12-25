"""Hourly task runner. Configure the host scheduler with the server environment."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
import main

if __name__ == "__main__":
    if main.mode != "production":
        raise SystemExit("Requires hosted mode")
    print(main.civic.monitor(main)["source"])
