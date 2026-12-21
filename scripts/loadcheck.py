"""Local, isolated ASGI capacity smoke check. No hosted credentials or external calls."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os, sys, tempfile, time, statistics
from fastapi.testclient import TestClient

with tempfile.TemporaryDirectory() as folder:
    os.environ.update(
        APP_ENV="demo", NAGAR_DB=str(Path(folder) / "load.db"), GEMINI_API_KEY=""
    )
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services/api"))
    import main

    with TestClient(main.app, base_url="http://testserver/api/v1/") as client:
        login = client.post(
            "auth/login", json=dict(name="officer", password="Kanpur!2026")
        )
        login.raise_for_status()
        headers = {"Authorization": "Bearer " + login.json()["token"]}

        def request(i):
            start = time.perf_counter()
            if i % 10 == 0:
                r = client.post(
                    "complaints/KN-201/road",
                    headers=headers,
                    json=dict(x=80.34, y=26.47),
                )
            elif i % 3 == 0:
                r = client.post("preview", json=dict(rain=i % 100))
            else:
                r = client.get("complaints", headers=headers)
            return r.status_code, (time.perf_counter() - start) * 1000

        with ThreadPoolExecutor(8) as pool:
            start = time.perf_counter()
            results = list(pool.map(request, range(120)))
            duration = time.perf_counter() - start
        times = sorted(t for _, t in results)
        failures = sum(code != 200 for code, _ in results)
        print(
            "Local ASGI · 120 requests · 8 threads · %d failures · %.1f req/s · median %.1f ms · p95 %.1f ms"
            % (failures, 120 / duration, statistics.median(times), times[113])
        )
        if failures:
            raise SystemExit(1)
