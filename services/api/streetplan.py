"""Small directed OSM fleet plans. Missing edges are never drawn as straight roads."""

from functools import lru_cache
from math import ceil

import kanpur
import networkx as nx
from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from pydantic import BaseModel, Field


class Trip(BaseModel):
    x: float = Field(80.32, ge=80.26, le=80.40)
    y: float = Field(26.48, ge=26.425, le=26.535)
    capacity: int = Field(4, ge=1, le=15)
    minutes: int = Field(120, ge=10, le=480)
    vehicles: int = Field(2, ge=1, le=8)
    ward_floor: int = Field(0, ge=0, le=12)
    urgent_by: int = Field(0, ge=0, le=480)
    deadlines: dict[str, int] = Field(default_factory=dict, max_length=12)
    ids: list[str] = Field(default_factory=list, max_length=12)


@lru_cache(256)
def closest(x, y):
    g = kanpur.network()
    v = min(g, key=lambda i: kanpur.distance((x, y), kanpur.points[i]))
    return v, round(kanpur.distance((x, y), kanpur.points[v]))


@lru_cache(512)
def leg(a, b):
    try:
        d, line = nx.bidirectional_dijkstra(kanpur.network(), a, b, weight="length")
        return (ceil(d), line)
    except nx.NetworkXNoPath:
        return None


def plan(b, rows, fleet):
    from signals import require

    start, gap = closest(b.x, b.y)
    require(gap <= 500, "Choose a depot within 500 m of a mapped street", 422)
    fleet = fleet[: b.vehicles]
    require(fleet, "No available truck and worker pair", 409)
    wards = {r["id"]: r.get("ward", "") for r in rows}
    require(
        all(k in wards and 1 <= v <= 480 for k, v in b.deadlines.items()),
        "Choose a selected case and a deadline of 1–480 minutes",
        422,
    )
    nodes = [start]
    jobs = []
    skipped = []
    for r in rows:
        v, d = closest(r["x"], r["y"])
        deadline = b.deadlines.get(
            r["id"], b.urgent_by if r.get("priority") == "High" else 0
        )
        if 0 < deadline < 5 or d > 500 or not leg(start, v) or not leg(v, start):
            skipped.append(r["id"])
            continue
        nodes.append(v)
        jobs.append(
            dict(
                id=r["id"], gap=d, deadline=deadline, urgent=r.get("priority") == "High"
            )
        )
    result = dict(routes=[], unserved=skipped, km=0, depotGap=gap, baseline=None)
    if b.ward_floor:
        require(
            len(set(wards.values())) * b.ward_floor <= len(fleet) * b.capacity
            and all(
                sum(wards[j["id"]] == ward for j in jobs) >= b.ward_floor
                for ward in set(wards.values())
            ),
            "Ward minimum infeasible. Check road access, deadlines or capacity.",
            422,
        )
    if not jobs:
        return result
    n = len(nodes)
    matrix = [[leg(i, j)[0] for j in nodes] for i in nodes]
    manager = pywrapcp.RoutingIndexManager(n, len(fleet), 0)
    routing = pywrapcp.RoutingModel(manager)
    idx = manager.IndexToNode
    metres = routing.RegisterTransitCallback(lambda i, j: matrix[idx(i)][idx(j)])
    routing.SetArcCostEvaluatorOfAllVehicles(metres)
    load = routing.RegisterUnaryTransitCallback(lambda i: int(idx(i) != 0))
    routing.AddDimension(load, 0, b.capacity, True, "Stops")
    # 18 km/h + five minutes on site. Round each leg up to a second.
    seconds = routing.RegisterTransitCallback(
        lambda i, j: ceil(matrix[idx(i)][idx(j)] / 5) + 300 * int(idx(i) != 0)
    )
    routing.AddDimension(seconds, 0, b.minutes * 60, True, "Shift")
    for i in range(1, n):
        deadline = jobs[i - 1]["deadline"]
        if deadline:
            routing.GetDimensionOrDie("Shift").CumulVar(manager.NodeToIndex(i)).SetMax(
                (deadline - 5) * 60
            )
        routing.AddDisjunction(
            [manager.NodeToIndex(i)], 10000000 + 500000 * int(jobs[i - 1]["urgent"])
        )
    if b.ward_floor:
        for ward in sorted(set(wards.values())):
            routing.solver().Add(
                sum(
                    routing.ActiveVar(manager.NodeToIndex(i))
                    for i, j in enumerate(jobs, 1)
                    if wards[j["id"]] == ward
                )
                >= b.ward_floor
            )
    opt = pywrapcp.DefaultRoutingSearchParameters()
    opt.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    )
    opt.time_limit.seconds = 1
    solution = routing.SolveWithParameters(opt)
    require(
        solution,
        "No plan found within the search limit. Try more time, more trucks or a lower ward minimum.",
        422,
    )
    used = set()
    total = baseline = 0
    for k, vehicle in enumerate(fleet):
        a = routing.Start(k)
        order = []
        line = [kanpur.points[start]]
        length = 0
        while not routing.IsEnd(a):
            i = idx(a)
            a = solution.Value(routing.NextVar(a))
            j = idx(a)
            if j:
                order.append(j)
            length += matrix[i][j]
            line.extend(kanpur.points[p] for p in leg(nodes[i], nodes[j])[1][1:])
        if order:
            used.update(order)
            total += length
            baseline += sum(matrix[0][i] + matrix[i][0] for i in order)
            result["routes"].append(
                dict(
                    vehicle=vehicle,
                    stops=[jobs[i - 1] for i in order],
                    line=line,
                    km=round(length / 1000, 2),
                    minutes=ceil(
                        solution.Value(routing.GetDimensionOrDie("Shift").CumulVar(a))
                        / 60
                    ),
                )
            )
    skipped.extend(j["id"] for i, j in enumerate(jobs, 1) if i not in used)
    result.update(km=round(total / 1000, 2), baseline=round(baseline / 1000, 2))
    return result
