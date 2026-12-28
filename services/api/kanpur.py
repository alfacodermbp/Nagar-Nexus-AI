"""OSM topology and historical DataMeet polygons. All coordinates are lon, lat."""

import gzip
import json
import math
from functools import lru_cache
from pathlib import Path

import networkx as nx
from fastapi import HTTPException

points, edges, boundaries = json.loads(
    gzip.decompress(Path(__file__).with_name("kanpur.json.gz").read_bytes())
)
points = {int(i): xy for i, xy in points.items()}


def contains(ring, x, y):
    hit = False
    for (a, b), (c, d) in zip(ring, ring[1:]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit


def ward(x, y):
    matches = {
        name
        for name, rings in boundaries
        if contains(rings[0], x, y) and not any(contains(r, x, y) for r in rings[1:])
    }
    return next(iter(matches)) if len(matches) == 1 else "Ward unverified"


def distance(a, b):
    return math.hypot((a[0] - b[0]) * 99600, (a[1] - b[1]) * 110800)


@lru_cache(maxsize=1)
def network():
    g = nx.DiGraph()
    for a, b, one_way in edges:
        cost = distance(points[a], points[b])
        g.add_edge(a, b, length=cost)
        if not one_way:
            g.add_edge(b, a, length=cost)
    return g


def route(start, end):
    g = network()

    def snap(xy):
        node = min(g, key=lambda i: distance(points[i], xy))
        gap = distance(points[node], xy)
        if gap > 500:
            raise HTTPException(422, "No mapped road within 500 m")
        return node, round(gap)

    a, first = snap(start)
    b, last = snap(end)
    try:
        d, path = nx.bidirectional_dijkstra(g, a, b, weight="length")
    except nx.NetworkXNoPath:
        raise HTTPException(422, "No connected road in this extract") from None
    return dict(
        line=[points[i] for i in path],
        km=round(d / 1000, 2),
        startGap=first,
        endGap=last,
    )


@lru_cache(1)
def _surface():
    return json.loads(
        gzip.decompress(Path(__file__).with_name("terrain.json.gz").read_bytes())
    )


def surface(x, y):
    if not (80.26 <= x <= 80.4 and 26.425 <= y <= 26.535):
        return None
    z, slope = _surface()[min(131, int((26.535 - y) * 1200))][
        min(167, int((x - 80.26) * 1200))
    ]
    return dict(m=z / 10, slope=slope / 10)
