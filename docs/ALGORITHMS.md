# Decision model

CityGraph snaps each active report to the closest of 49 synthetic junctions. A directed graph connects wards, homes, reports, drains, crew, trucks and facilities. The undirected road graph gives connected components, cut vertices, bridges and Dijkstra paths from J24. Road segment weights represent half-length in km. Other link weights are illustrative. Pulse groups by snapped junction and compares consecutive 24-hour windows. Sparse reporting can hide unmet demand.

FutureLab removes forced and flood-sensitive links before routing. Waterlogging = min(100, rain / drainage × (35 + 0.8 × obstruction)). Severity is 3 for drains, 2 for missed pickup or dumping, otherwise 1. Post-service cleanup and drainage relief scale with selected severity divided by three times active demand, discounted linearly by delay relative to shift length. All plans use the same initial graph. No feedback from cleared roads into dispatch during a run.

Each reachable job uses a separate round trip at 18 km/h plus 10 minutes, ₹250 plus ₹25/km, rounded up. CP-SAT chooses at most one truck per job within total budget, per-truck time and capacity and available crew. Utility sums 100 plus weighted severity and high priority, plus 60 near a facility, minus rounded metres/500 and floor(cost/30). Equity adds a rounded-up minimum per ward with demand. Infeasible plans are flagged. A feasible solution within 0.6 seconds may be suboptimal. Search is combinatorial with one Boolean per job and truck. Only the latest 80 jobs enter the solver. Extra demand stays in the coverage denominator.

FIFO, nearest and priority each try the least loaded feasible vehicle in order. Compare against no action. The separate Simulate tool supports multi-stop routing. Neither planner authorizes assignments.


The [PS 04 calculation notes](PS04.md#calculations-and-assumptions) cover interpolation, projection, diversions, stale data, event grouping, density clustering and channel-aware selection before the 80-stop cap.


## Camera matching and scenario coupling

Red-dominant connected components at 160 × 90 propose up to 32 patches. A learned 576 → 48 → 1 classifier scores each normalized crop. Overlap suppression uses IoU 0.45. At most eight candidates survive. A candidate inherits a short-lived ID at IoU ≥ 0.32 when successive samples are less than 12 seconds apart. Default persistence is three consecutive samples scoring ≥ 0.85. Blank frames reset matching. Findings are suppressed for five minutes per case, so multiple candidates on one case can be merged. No personal identities are inferred.

The risk tag becomes High for a high-priority unresolved case and a score above 0.90. A time join looks for the closest matching device and mission within three seconds, with heartbeat and a GPS fix of at least 3. Only paired live bridge or simulated replay contexts may use that approximate position. Without those conditions the UI displays a case pin only. In opted-in scenarios each distinct active case with approved evidence adds four modeled waste points before the existing cap. This heuristic supports sensitivity analysis and has no empirical calibration.

Inference latency excludes network and decoding. Sample FPS is 1,000,000 divided by the gap between consecutive sampled frame timestamps in microseconds. Battery, altitude and speed plots use the stored mission history.
