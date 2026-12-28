"""30 synthetic stop sets on directed Kanpur roads. Same depot, capacity and return deadline."""

import csv, random, sys, time, statistics
from pathlib import Path

sys.path.insert(0, "services/api")
from streetplan import Trip, closest, leg, plan
from kanpur import points

rng = random.Random(408)
depot, _ = closest(80.32, 26.48)
pool = []
for _ in range(100):
    node, gap = closest(
        80.32 + rng.uniform(-0.024, 0.024), 26.48 + rng.uniform(-0.022, 0.022)
    )
    if (
        node != depot
        and gap < 300
        and node not in pool
        and leg(depot, node)
        and leg(node, depot)
    ):
        pool.append(node)
    if len(pool) == 15:
        break
assert len(pool) == 15
wards = {
    node: str(i // 5) for i, node in enumerate(sorted(pool, key=lambda j: points[j][0]))
}


def seconds(a, b):
    return (leg(a, b)[0] + 4) // 5


results = []
for run in range(30):
    nodes = rng.sample(pool, 3 + run % 10)
    size = 1 + run % 3
    b = Trip(
        capacity=rng.randint(2, 5), minutes=rng.choice((30, 45, 60, 90)), vehicles=size
    )
    rows = [
        {
            "id": str(i),
            "x": points[i][0],
            "y": points[i][1],
            "priority": "High" if k % 3 == 0 else "Normal",
            "ward": wards[i],
        }
        for k, i in enumerate(nodes)
    ]
    fleet = list(range(size))
    for mode in ("Nearest", "Optimized"):
        start = time.perf_counter()
        km = 0
        todo = nodes.copy()
        if mode == "Nearest":
            for _ in fleet:
                v = depot
                remaining = b.minutes * 60
                for _ in range(b.capacity):
                    possible = [
                        j
                        for j in todo
                        if seconds(v, j) + 300 + seconds(j, depot) <= remaining
                    ]
                    if not possible:
                        break
                    j = min(possible, key=lambda j: leg(v, j)[0])
                    km += leg(v, j)[0] / 1000
                    remaining -= seconds(v, j) + 300
                    todo.remove(j)
                    v = j
                km += leg(v, depot)[0] / 1000
        else:
            answer = plan(b, rows, fleet)
            for route in answer["routes"]:
                assert (
                    len(route["stops"]) <= b.capacity and route["minutes"] <= b.minutes
                )
                assert route["line"][0] == route["line"][-1] == points[depot]
            km = answer["km"]
            todo = list(map(int, answer["unserved"]))
        elapsed = (time.perf_counter() - start) * 1000
        served = [r for r in rows if int(r["id"]) not in todo]
        results.append(
            {
                "run": run,
                "method": mode,
                "n": len(nodes),
                "trucks": size,
                "shift": b.minutes,
                "capacity": b.capacity,
                "km": round(km, 2),
                "inr": round(250 * len(served) + 25 * round(km, 2), 2),
                "served": len(served),
                "urgent": sum(r["priority"] == "High" for r in served),
                "wards": len({r["ward"] for r in served}),
                "ms": round(elapsed, 2),
            }
        )
with Path("docs/roads.csv").open("w", newline="") as f:
    w = csv.DictWriter(f, results[0].keys())
    w.writeheader()
    w.writerows(results)
for m in ("Nearest", "Optimized"):
    print(
        m,
        {
            k: round(statistics.mean(r[k] for r in results if r["method"] == m), 2)
            for k in ("km", "inr", "served", "urgent", "wards", "ms")
        },
    )
print(
    "Nearest cheaper",
    sum(a["inr"] < b["inr"] for a, b in zip(results[::2], results[1::2])),
)
