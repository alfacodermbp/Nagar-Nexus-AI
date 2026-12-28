"""Reproducible resource stress tests, synthetic grid. Runtime is machine specific."""

import csv
import json
import random
import statistics
import sys
from pathlib import Path

sys.path.insert(0, "services/api")
from engine import Scenario, point
from futurelab import compare

rng = random.Random(404)
results = []
for i in range(30):
    n = 4 + 4 * (i % 6)
    rows = []
    for j in range(n):
        x, y = point(rng.randrange(49))
        rows.append(
            dict(
                id=f"C{j}",
                x=x,
                y=y,
                created=j,
                ward=f"W{j % 3}",
                priority=rng.choice(["High", "Normal"]),
                category=rng.choice(
                    ["Blocked drain", "Illegal dumping", "Missed collection"]
                ),
            )
        )
    s = Scenario(
        budget=rng.randrange(8, 50) * 100,
        rain=rng.randrange(130),
        workers=rng.randint(1, 3),
        vehicles=3,
        capacity=rng.randint(2, 6),
        deadline=rng.choice([60, 90, 120, 180]),
    )
    a = compare(s, rows, ["A", "B", "C"])
    for name, p in a["plans"].items():
        assert (
            p["cost"] <= s.budget
            and p["finish"] <= s.deadline
            and p["used"] <= s.workers
        )
        assert all(len(t["stops"]) <= s.capacity for t in p["routes"])
        results.append(
            dict(
                run=i,
                n=n,
                budget=s.budget,
                rain=s.rain,
                workers=s.workers,
                capacity=s.capacity,
                deadline=s.deadline,
                strategy=name,
                status=p["status"],
                km=p["km"],
                cost=p["cost"],
                coverage=p["coverage"],
                risk=p["delta"],
                missed=len(p["unmet"]),
                utility=p["utility"],
                suite_ms=a["runtime"],
            )
        )
with open("docs/scenarios.csv", "w", newline="") as f:
    w = csv.DictWriter(f, results[0].keys())
    w.writeheader()
    w.writerows(results)
by = {name: [r for r in results if r["strategy"] == name] for name in a["plans"]}
summary = {
    name: {
        k: round(statistics.mean(r[k] for r in values), 2)
        for k in ("km", "cost", "coverage", "risk", "missed", "utility", "suite_ms")
    }
    for name, values in by.items()
}
print(summary)
print(
    sum(b["cost"] < o["cost"] for b, o in zip(by["Nearest"], by["Optimized"])),
    sum(b["status"] == "INFEASIBLE" for b in by["Equity"]),
)
Path("apps/web/app/bench.json").write_text(json.dumps(summary, indent=2))
