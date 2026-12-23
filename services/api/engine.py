import math
import networkx as nx
from pydantic import BaseModel, Field, field_validator
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

wards = ["Kakadeo", "Swaroop Nagar", "Fazalganj", "Civil Lines"]


def ward(x, y):
    return wards[int(x >= 80.33) + 2 * int(y < 26.48)]


def point(i):
    return [round(80.27 + i % 7 * 0.02, 4), round(26.525 - i // 7 * 0.015, 4)]


def snap(c):
    return min(range(49), key=lambda i: math.dist(point(i), [c["x"], c["y"]]))


def index(metrics, weights=(30, 25, 20, 15, 10)):
    if len(metrics) != 5 or None in metrics:
        return None
    if (
        len(weights) != 5
        or min(weights) < 0
        or not sum(weights)
        or not all(0 <= m <= 1 for m in metrics)
    ):
        raise ValueError()
    return round(sum(a * b for a, b in zip(metrics, weights)) * 100 / sum(weights), 1)


class Scenario(BaseModel):
    include_sky: bool = False
    budget: int = Field(3000, ge=0, le=1000000)
    minimum: int = Field(25, ge=0, le=100)
    delay: int = Field(0, ge=0, le=480)
    drainage: int = Field(100, ge=10, le=300)
    risk_weight: int = Field(40, ge=0, le=500)
    urgency_weight: int = Field(70, ge=0, le=500)
    closed_edges: list[tuple[int, int]] = Field(default_factory=list, max_length=84)

    @field_validator("closed_edges")
    @classmethod
    def valid_roads(cls, edges):
        for i, j in edges:
            if not (0 <= i < j < 49 and (j - i == 7 or (j - i == 1 and j % 7))):
                raise ValueError("Unknown road")
        return sorted(set(edges))

    rain: int = Field(60, ge=0, le=300)
    blockage: int = Field(45, ge=0, le=100)
    waste: int = Field(60, ge=0, le=100)
    closures: int = Field(0, ge=0, le=12)
    vehicles: int = Field(2, ge=0, le=3)
    workers: int = Field(2, ge=0, le=3)
    cleanup: int = Field(40, ge=0, le=100)
    drains: int = Field(50, ge=0, le=100)
    capacity: int = Field(5, ge=1, le=20)
    deadline: int = Field(120, ge=1, le=480)


def model(s, cases, after):
    missed = sum(c["category"] == "Missed collection" for c in cases)
    waste = min(
        100,
        s.waste
        + 4 * sum(bool(c.get("sky_reviewed")) for c in cases)
        + missed * 6
        + len(cases) * 2,
    ) * (1 - s.cleanup / 100 if after else 1)
    block = min(
        100,
        s.blockage
        + 0.35 * waste
        + 5 * sum(c["category"] == "Blocked drain" for c in cases),
    ) * (1 - s.drains / 100 if after else 1)
    flood = min(100, s.rain / s.drainage * (35 + 0.8 * block))
    g = nx.Graph()
    g.add_nodes_from(range(49))
    closed = []
    for i in range(49):
        for j in [i + 1, i + 7]:
            if j >= 49 or j == i + 1 and j % 7 == 0:
                continue
            if (
                (i, j) in s.closed_edges
                or len(closed) < s.closures
                or flood > 40 + (i * 17 + j * 7) % 74
            ):
                closed.append([point(i), point(j)])
            else:
                d = 1990 if j == i + 1 else 1668
                g.add_edge(i, j, d=d, cost=int(d * (1 + flood * ((i + j) % 4) / 300)))
    risk = dict(
        Waterlogging=round(flood),
        Waste=round(waste),
        Obstruction=round(block),
        Access=round(len(closed) * 100 / 84),
        Recurrence=min(100, missed * 20),
        Sanitation=round((block + waste) / 2),
    )
    return g, dict(
        risk=risk,
        closed=closed,
        hospitals=sum(nx.has_path(g, 24, h) for h in [9, 33]),
        area=round(len(closed) * 0.09, 2),
        action="Clear drains first" if block > 50 else "Prioritize missed pickups",
    )


def solve(g, s, cases):
    n = min(s.vehicles, s.workers)
    nodes = [24] + list(map(snap, cases))
    result = dict(
        routes=[], km=0, minutes=0, baseline=None, unserved=[c["id"] for c in cases]
    )
    if not n or not cases:
        return result
    paths = dict(nx.all_pairs_dijkstra_path(g, weight="cost"))

    def dist(i, j, key="d"):
        p = paths[nodes[i]].get(nodes[j])
        return nx.path_weight(g, p, key) if p else 10**7

    base = sum(dist(i, (i + 1) % len(nodes)) for i in range(len(nodes)))
    if base < 10**7:
        result["baseline"] = round(base / 1000, 2)
    m = pywrapcp.RoutingIndexManager(len(nodes), n, 0)
    r = pywrapcp.RoutingModel(m)
    idx = m.IndexToNode
    cost = r.RegisterTransitCallback(lambda i, j: dist(idx(i), idx(j), "cost"))
    r.SetArcCostEvaluatorOfAllVehicles(cost)
    r.AddDimension(
        r.RegisterUnaryTransitCallback(lambda i: int(idx(i) != 0)),
        0,
        s.capacity,
        True,
        "Load",
    )
    r.AddDimension(
        r.RegisterTransitCallback(
            lambda i, j: math.ceil(dist(idx(i), idx(j)) / 300) + 4 * int(idx(i) != 0)
        ),
        0,
        s.deadline,
        True,
        "Time",
    )
    for i, c in enumerate(cases, 1):
        r.AddDisjunction(
            [m.NodeToIndex(i)], 1000000 if c["priority"] == "High" else 150000
        )
    opts = pywrapcp.DefaultRoutingSearchParameters()
    opts.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    )
    opts.time_limit.FromMilliseconds(400)
    sol = r.SolveWithParameters(opts)
    if not sol:
        return result
    for v in range(n):
        i = r.Start(v)
        line = []
        stops = []
        while not r.IsEnd(i):
            j = sol.Value(r.NextVar(i))
            a, b = idx(i), idx(j)
            line.extend(map(point, paths[nodes[a]][nodes[b]]))
            result["km"] += dist(a, b) / 1000
            if b:
                cid = cases[b - 1]["id"]
                stops.append(cid)
                result["unserved"].remove(cid)
            i = j
        if stops:
            minutes = sol.Value(r.GetDimensionOrDie("Time").CumulVar(i))
            result["minutes"] += minutes
            result["routes"].append(
                dict(line=line, stops=stops, minutes=minutes, vehicle=v + 1)
            )
    result["km"] = round(result["km"], 2)
    return result
