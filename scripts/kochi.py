"""Historical timetable validation only. Keep the original archive local."""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, "services/api")
from transit import import_gtfs

p = Path(".vercel/kochi.zip")
p.parent.mkdir(exist_ok=True)
url = "https://kochimetro.org/opendata/KMRLOpenData.zip"
data = (
    p.read_bytes()
    if p.exists()
    else urllib.request.urlopen(url, timeout=30).read(5000000)
)
if (
    hashlib.sha256(data).hexdigest()
    != "26347766f41574bbde22e57c1ac12d8c169baed10ea7ea232008ffb428fcb158"
):
    raise ValueError("New edition. Review calendar and terms before import")
p.write_bytes(data)
days = {}
for day in ("20250105", "20250106"):
    feed = import_gtfs(data, day, city="Kochi")
    stops = {s[0]: s[1] for t in feed.trips for s in t.stops}
    assert len(stops) == 25 and not feed.buses
    days[day] = len(feed.trips)
for day, city in (("20270101", "Kochi"), ("20250106", "Kanpur")):
    try:
        import_gtfs(data, day, city=city)
    except ValueError:
        continue
    raise AssertionError(city)
print(days)
Path("apps/web/app/kochi.json").write_text(
    json.dumps(dict(source=url, days=days, stations=sorted(stops.values())), indent=2)
)
