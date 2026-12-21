"""Single-stop return trips keep costs and time ceilings exact."""

import math, time
from collections import Counter
import networkx as nx
from ortools.sat.python import cp_model
from engine import model, point, snap
from citygraph import trace

VERSION = "kanpur-grid-2"


def compare(s, rows, fleet):
    start = time.perf_counter()
    n = min(len(fleet), s.vehicles, s.workers)
    road, base = model(s, rows, False)
    paths = nx.single_source_dijkstra_path(road, 24, weight="d")
    jobs = []
    for c in rows[:80]:
        i = snap(c)
        if i not in paths:
            continue
        path = paths[i]
        d = nx.path_weight(road, path, "d") * 2
        cost = 250 + math.ceil(d * 0.025)
        mins = 10 + math.ceil(d / 300)
        severity = (
            3
            if c["category"] == "Blocked drain"
            else 2
            if c["category"] in ["Illegal dumping", "Missed collection"]
            else 1
        )
        urgent = int(c["priority"] == "High")
        near = int(min(math.dist(point(i), point(h)) for h in [9, 33, 16]) < 0.025)
        utility = (
            100
            + s.risk_weight * severity
            + urgent * s.urgency_weight
            + near * 60
            - round(d / 500)
            - cost // 30
        )
        jobs.append(
            dict(
                id=c["id"],
                ward=c["ward"],
                path=path,
                meters=d,
                cost=cost,
                minutes=mins,
                benefit=severity,
                urgent=urgent,
                near=near,
                utility=utility,
                at=c["created"],
            )
        )
    counts = Counter(c["ward"] for c in rows)
    need = {w: math.ceil(k * s.minimum / 100) for w, k in counts.items()}
    shift = max(0, s.deadline - s.delay)

    def optimize(equity):
        m = cp_model.CpModel()
        x = [[m.new_bool_var(f"x{i}_{v}") for v in range(n)] for i in range(len(jobs))]
        chosen = [sum(a) for a in x]
        for y in chosen:
            m.add(y <= 1)
        for v in range(n):
            m.add(sum(x[i][v] for i in range(len(jobs))) <= s.capacity)
            m.add(sum(x[i][v] * j["minutes"] for i, j in enumerate(jobs)) <= shift)
        m.add(sum(y * j["cost"] for y, j in zip(chosen, jobs)) <= s.budget)
        if equity:
            for w, k in need.items():
                m.add(sum(y for y, j in zip(chosen, jobs) if j["ward"] == w) >= k)
        m.maximize(sum(y * j["utility"] for y, j in zip(chosen, jobs)))
        solver = cp_model.CpSolver()
        solver.parameters.num_search_workers = 1
        solver.parameters.random_seed = 17
        solver.parameters.max_time_in_seconds = 0.6
        status = solver.solve(m)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return [], solver.status_name(status)
        return [
            (j, v) for j, a in zip(jobs, x) for v, y in enumerate(a) if solver.value(y)
        ], solver.status_name(status)

    def greedy(key):
        remaining = s.budget
        clocks = [0] * n
        loads = [0] * n
        out = []
        for j in sorted(jobs, key=key):
            for v in sorted(range(n), key=lambda k: clocks[k]):
                if (
                    j["cost"] <= remaining
                    and clocks[v] + j["minutes"] <= shift
                    and loads[v] < s.capacity
                ):
                    remaining -= j["cost"]
                    clocks[v] += j["minutes"]
                    loads[v] += 1
                    out.append((j, v))
                    break
        return out

    def summarize(pairs, status):
        chosen = [
            {
                **{k: v for k, v in j.items() if k not in ("path", "at")},
                "vehicle": fleet[v],
            }
            for j, v in pairs
        ]
        ids = {j["id"] for j in chosen}
        served = Counter(j["ward"] for j in chosen)
        total = sum(j["cost"] for j in chosen)
        minutes = sum(j["minutes"] for j in chosen)
        routes = []
        finish = s.delay
        for v in range(n):
            stops = []
            line = []
            duration = 0
            for j, truck in pairs:
                if truck != v:
                    continue
                stops.append(j["id"])
                line.extend(point(i) for i in j["path"] + j["path"][-2::-1])
                duration += j["minutes"]
            if stops:
                routes.append(
                    dict(vehicle=fleet[v], line=line, minutes=duration, stops=stops)
                )
            finish = max(finish, s.delay + duration)
        fraction = sum(j["benefit"] for j in chosen) / max(1, len(rows) * 3)
        effect = fraction * (1 - s.delay / max(1, s.deadline))
        _, state = model(
            s.model_copy(
                update=dict(cleanup=s.cleanup * effect, drains=s.drains * effect)
            ),
            rows,
            True,
        )
        unmet = [w for w, k in need.items() if served[w] < k]
        deferred = [c["id"] for c in rows if c["id"] not in ids]
        return dict(
            **state,
            status=status,
            selected=chosen,
            unserved=deferred,
            cost=total,
            balance=s.budget - total,
            finish=finish if chosen else 0,
            minutes=minutes,
            km=round(sum(j["meters"] for j in chosen) / 1000, 2),
            coverage=round(100 * len(ids) / len(rows), 1) if rows else None,
            used=len(routes),
            available=n,
            unmet=unmet,
            wards={w: [served[w], k, need[w]] for w, k in counts.items()},
            routes=routes,
            baseline=None,
            delta=base["risk"]["Waterlogging"] - state["risk"]["Waterlogging"],
            utility=sum(j["utility"] for j in chosen),
        )

    plans = {"No action": summarize([], "BASELINE")}
    for label, key in [
        ("FIFO", lambda j: j["at"]),
        ("Nearest", lambda j: j["meters"]),
        ("Priority", lambda j: (-j["urgent"], j["at"])),
    ]:
        plans[label] = summarize(greedy(key), "GREEDY")
    for label, fair in [("Optimized", False), ("Equity", True)]:
        plans[label] = summarize(*optimize(fair))
    return dict(
        plans=plans,
        graph=trace(road, rows[:80], fleet[:n], n),
        unreachable=[r["id"] for r in rows if snap(r) not in paths],
        overflow=max(0, len(rows) - 80),
        version=VERSION,
        source="SIMULATED · synthetic Kanpur grid",
        at=time.time_ns() // 1000,
        runtime=round((time.perf_counter() - start) * 1000, 1),
        inputs=s.model_dump(),
        assumptions="Return to depot per stop. ₹250 + ₹25/km. 18 km/h, 10 min service. Risk relief scales with severity served and delay. Proximity links are hypothetical.",
    )
