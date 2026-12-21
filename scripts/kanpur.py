"""Rebuild attributed Kanpur map layers. Use --refresh for a fresh snapshot."""

import gzip, json, math, sys
from pathlib import Path
from collections import defaultdict
import httpx

root = Path(__file__).resolve().parents[1]
source = root / ".env.osm-temp"
wardfile = root / ".env.ward"
query = '[out:json][timeout:55];(way["highway"~"^(primary|secondary|tertiary|trunk|residential|unclassified)(_link)?$"](26.425,80.26,26.535,80.40);way["waterway"](26.425,80.26,26.535,80.40);nwr["amenity"="hospital"]["name"](26.425,80.26,26.535,80.40););out geom;'
if "--refresh" in sys.argv:
    w = httpx.get(
        "https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/master/Kanpur/Kanpur_wards.geojson",
        timeout=40,
    )
    w.raise_for_status()
    o = httpx.post(
        "https://overpass-api.de/api/interpreter",
        data={"data": query},
        headers={"User-Agent": "NagarNexus/1.0 (Kanpur project)"},
        timeout=95,
    )
    o.raise_for_status()
    if (
        len(o.json()["elements"]) < 1000
        or o.json().get("remark")
        or not w.json()["features"]
    ):
        raise ValueError("Incomplete response")
    source.write_bytes(o.content)
    wardfile.write_bytes(w.content)
ward_data = []
for f in json.loads(wardfile.read_bytes())["features"]:
    props = f["properties"]
    if not props["Ward No"]:
        continue
    rings = [
        [
            [
                round(math.degrees(x / 6378137), 6),
                round(math.degrees(math.atan(math.sinh(y / 6378137))), 6),
            ]
            for x, y in ring
        ]
        for ring in f["geometry"]["coordinates"]
    ]
    ward_data.append([f"{props['Ward Name']} (W{props['Ward No']})", rings])
osm = json.loads(source.read_bytes())
layers = defaultdict(list)
points = {}
roads = []
hospitals = []


def inside(x, y):
    return 80.26 <= x <= 80.4 and 26.425 <= y <= 26.535


def path(line):
    return "M" + " ".join(
        f"{(x - 80.26) * 6000:.1f},{(26.535 - y) * 6000:.1f}" for x, y in line
    )


for e in osm["elements"]:
    t = e.get("tags", {})
    geom = [(p["lon"], p["lat"]) for p in e.get("geometry", [e]) if p and "lon" in p]
    if not geom:
        continue
    if t.get("amenity") == "hospital":
        x, y = [round(sum(a) / len(a), 6) for a in zip(*geom)]
        if inside(x, y):
            hospitals.append([x, y, t["name"]])
    if "waterway" in t:
        layers[
            "rivers"
            if t["waterway"] == "river"
            else "drains"
            if t["waterway"] == "drain"
            else "water"
        ].append(path(geom))
    if "highway" not in t or len(geom) != len(e.get("nodes", [])):
        continue
    layers[
        "streets" if t["highway"] in ("residential", "unclassified") else "roads"
    ].append(path(geom))
    if any(
        t.get(k) in ("private", "no")
        for k in ["access", "motor_vehicle", "vehicle", "motorcar"]
    ):
        continue
    one = t.get("oneway", "yes" if t.get("junction") == "roundabout" else "no")
    for node, xy in zip(e["nodes"], geom):
        if inside(*xy):
            points[node] = xy
    for a, b in zip(e["nodes"], e["nodes"][1:]):
        if a in points and b in points and a != b:
            roads.append(
                [b, a, 1] if one == "-1" else [a, b, int(one in ("yes", "1", "true"))]
            )
assert len(roads) > 1000 and len(hospitals) > 10 and len(ward_data) > 40


def pack(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()


api = root / "services/api"
web = root / "apps/web/public"
(api / "kanpur.json.gz").write_bytes(
    gzip.compress(pack([points, roads, ward_data]), mtime=0)
)
(web / "kanpur.json").write_bytes(
    pack(
        dict(
            **{k: "".join(v) for k, v in layers.items()},
            wards="".join(path(r) for _, rings in ward_data for r in rings),
            hospitals=hospitals,
            date=osm["osm3s"]["timestamp_osm_base"][:10],
        )
    )
)
print(
    len(points),
    "nodes",
    len(roads),
    "segments",
    len(hospitals),
    "hospitals",
    len(ward_data),
    "ward features",
    {k: len(v) for k, v in layers.items()},
)
