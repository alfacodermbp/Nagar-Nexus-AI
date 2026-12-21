"""Synthetic links for decision support. No inference of real drainage direction."""

from collections import defaultdict
import networkx as nx
from engine import point, snap, wards


def trace(roads, cases, fleet, crews):
    net = nx.DiGraph()

    def node(name, kind, idx):
        net.add_node(name, kind=kind, xy=point(idx))

    def link(a, b, kind, w):
        net.add_edge(a, b, kind=kind, weight=w)

    for i in roads:
        node(f"J{i}", "Junction", i)
    for a, b, d in roads.edges(data=True):
        m = f"Road {a}–{b}"
        node(m, "Road segment", a)
        net.nodes[m]["xy"] = [(x + y) / 2 for x, y in zip(point(a), point(b))]
        for i in [a, b]:
            link(f"J{i}", m, "road", d["d"] / 2000)
            link(m, f"J{i}", "road", d["d"] / 2000)
    for i, asset in [(9, "Hospital west"), (33, "Hospital east"), (16, "School")]:
        node(asset, asset.split()[0], i)
        link(f"J{i}", asset, "access", 1)
    for i, w in enumerate(wards):
        j = [15, 18, 29, 32][i]
        node(w, "Ward", j)
        node(w + " homes", "Residential zone", j)
        link(w, w + " homes", "service", 0.8)
        link("J" + str(j), w + " homes", "access", 0.9)
    for v in fleet:
        node("Truck " + str(v), "Vehicle", 24)
        link("Truck " + str(v), "J24", "deployment", 1)
    for k in range(crews):
        name = f"Crew {k + 1}"
        node(name, "Team", 24)
        if k < len(fleet):
            link(name, "Truck " + str(fleet[k]), "assignment", 1)
    clusters = defaultdict(list)
    for c in cases:
        i = snap(c)
        clusters[i].append(c)
        drain = f"Drain {i}"
        node(drain, "Drain", i)
        node(
            c["id"],
            "Dumping" if c["category"] == "Illegal dumping" else "Collection",
            i,
        )
        net.nodes[c["id"]]["xy"] = [c["x"], c["y"]]
        if c["ward"] not in net:
            node(c["ward"], "Ward", i)
        link(c["ward"], c["id"], "service", 0.6)
        link(
            c["id"],
            drain,
            "proximity",
            0.9 if c["category"] == "Blocked drain" else 0.45,
        )
        link(drain, f"J{i}", "possible obstruction", 0.8)
        if c.get("vehicle") in fleet:
            link("Truck " + str(c["vehicle"]), c["id"], "assignment", 1)
    cuts = set(nx.articulation_points(roads))
    distances = nx.single_source_dijkstra_path_length(roads, 24, weight="d")
    assets = []
    for name, d in net.nodes(data=True):
        i = snap(dict(x=d["xy"][0], y=d["xy"][1]))
        assets.append(
            dict(
                id=name, **d, meters=distances.get(i), cut=name == f"J{i}" and i in cuts
            )
        )
    return dict(
        assets=assets,
        edges=[dict(a=a, b=b, **d) for a, b, d in net.edges(data=True)],
        components=nx.number_connected_components(roads),
        bridges=list(nx.bridges(roads)),
        hotspots=[
            dict(
                cell=i,
                xy=point(i),
                count=len(rows),
                missed=sum(c["category"] == "Missed collection" for c in rows),
                drains=sum(c["category"] == "Blocked drain" for c in rows),
                dumping=sum(c["category"] == "Illegal dumping" for c in rows),
                ids=[c["id"] for c in rows],
                times=sorted(c["created"] for c in rows),
            )
            for i, rows in sorted(clusters.items(), key=lambda kv: -len(kv[1]))
        ],
    )
