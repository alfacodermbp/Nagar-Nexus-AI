"""Local scenario for one pre-storm visit. Same graph and trip units as FutureLab."""

import math

import networkx as nx
from engine import model, snap
from ortools.sat.python import cp_model
from streetplan import closest, leg


def rescue(s, rows, fleet):
    base, state = model(s, rows, False)
    dry, _ = model(s.model_copy(update={"rain": 0}), rows, False)
    improved, _ = model(s, rows, True)
    teams = min(s.vehicles, s.workers, len(fleet))
    drains = [r for r in rows if r["category"] == "Blocked drain"]

    def stats(g):
        reach = nx.node_connected_component(g, 24)
        return dict(
            hospitals=sum(h in reach for h in (9, 33)),
            coverage=sum(snap(r) in reach for r in rows),
            roads=g.number_of_edges() - base.number_of_edges(),
        )

    original = stats(base)
    zero = dict(id=None, cost=0, minutes=0, risk=0, **original)
    jobs = []
    # A drain influences only nearby grid edges. Forced closures never reopen.
    for r in sorted(drains, key=lambda c: c["created"])[:80]:
        i = snap(r)
        depot, _ = closest(80.32, 26.48)
        site, gap_m = closest(r["x"], r["y"])
        out, back = (
            (leg(depot, site), leg(site, depot)) if gap_m <= 500 else (None, None)
        )
        distance = (
            out[0] + back[0] if out and back and nx.has_path(dry, 24, i) else None
        )
        cost = 250 + math.ceil((distance or 0) * 0.025)
        mins = 10 + math.ceil((distance or 0) / 300)
        reasons = []
        if distance is None:
            reasons.append("No pre-storm route")
        if not teams or not s.capacity:
            reasons.append("No available team")
        if cost > s.budget:
            reasons.append("Over budget")
        if mins + s.delay > s.deadline:
            reasons.append("Beyond shift")
        g = base.copy()

        def gap(n):
            return abs(i // 7 - n // 7) + abs(i % 7 - n % 7)

        for a, b, data in improved.edges(data=True):
            if min(gap(a), gap(b)) <= 1 and dry.has_edge(a, b) and not g.has_edge(a, b):
                g.add_edge(a, b, **data)
        current = stats(g)
        gain = current["coverage"] - original["coverage"]
        risk = round(current["roads"] * 100 / 84, 2)
        score = (
            1000000 * (current["hospitals"] - original["hospitals"])
            + 10000 * gain
            + 1000 * current["roads"]
            - cost
        )
        jobs.append(
            dict(
                id=r["id"],
                ward=r["ward"],
                drain=f"Drain {i}",
                cost=cost,
                minutes=mins,
                risk=risk,
                urgent=r.get("priority") == "High",
                inspect=gap_m > 100
                or not r.get("asset")
                or r.get("status") != "Verified",
                gap=gap_m,
                metres=distance,
                efficiency=round(current["roads"] * 1000 / cost, 2),
                reason=", ".join(reasons),
                score=score,
                **current,
            )
        )
    eligible = [j for j in jobs if not j["reason"]]
    best = zero
    if eligible:
        cp = cp_model.CpModel()
        pick = [cp.new_bool_var(str(i)) for i in range(len(eligible))]
        cp.add(sum(pick) <= min(1, teams))
        cp.add(sum(x * j["cost"] for x, j in zip(pick, eligible)) <= s.budget)
        cp.add(
            sum(x * j["minutes"] for x, j in zip(pick, eligible))
            <= max(0, s.deadline - s.delay)
        )
        cp.maximize(sum(x * j["score"] for x, j in zip(pick, eligible)))
        solver = cp_model.CpSolver()
        solver.parameters.num_search_workers = 1
        if solver.solve(cp) == cp_model.OPTIMAL:
            best = next((j for x, j in zip(pick, eligible) if solver.value(x)), zero)
    return dict(
        base=zero,
        oldest=eligible[0] if eligible else zero,
        nearest=min(eligible, key=lambda j: j["metres"], default=zero),
        priority=max(eligible, key=lambda j: j["urgent"], default=zero),
        best=best,
        candidates=jobs,
        total=len(rows),
        teams=teams,
        omitted=max(0, len(drains) - 80),
    )
