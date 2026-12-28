# PS 04 review · preview only

Independent engineering estimate, no competition score. Architecture 23→26/30, originality 19→21/25, feasibility 15→17/25, usability 15→17/20. Total 72→81. Added directed access checks, explicit inspection fallback, evidence links and reproducible comparisons. Field reliability remains the largest gap.

|Area and status|Severity and root cause|Change or outstanding fix|Acceptance test|
|---|---|---|---|
|GIS · PARTIAL|High. services/api/kanpur.py lacks surveyed assets and a hydraulic network.|Added surface context to fieldops.py. Obtain surveyed topology before flood predictions.|test_judge surface bounds, compare sites against known levels before operational use.|
|Waste · VERIFIED in simulation|High. streetplan.py dropped urgent stops at equal cost and had only a shift cutoff.|Priority penalties, optional case deadlines, urgent cutoff, hard ward minima, explicit infeasibility.|test_judge and scripts/roads.py cover capacity, urgency, return and shifts. Vehicle restrictions and traffic remain unknown.|
|Rescue · SIMULATED|High. rescue.py grid overstated reachability. The first OSM check hid inspection for an inaccessible report.|Directed sample-depot round trips, five alternatives, modeled impact per ₹1,000. Keep inspection available without promising dispatch.|field.spec.ts checks KN-206 at 553 m, beyond the snap limit. Confirm facilities and depth with city data.|
|Bins and transit · SIMULATED|High. No signed live Kanpur feeds in fieldops.py or transit.py.|Use demo labels, authenticated inputs and stale checks. Separate Kochi archive. Live transfers UNIMPLEMENTED.|test_fieldops, test_operations and scripts/kochi.py. Require operator schedule, real delays and transfer validation.|
|Drone and webcam · PARTIAL|High. sky.py previously generated stale packets before reset. Backend clock catches up on read, no always-on hosted consumer.|Skip reset catch-up. Passive MAVLink bridge and sampled camera only. No flight control.|test_judge, webcam.spec.ts and e2e.spec.ts cover replay, backpressure, sound and tab changes. Verify physical disconnect and reconnection on hardware.|
|Aerial waste · PARTIAL|High. ml/scripts/waste_masks.py has only one source survey. Other classes lack accepted object labels.|Keep checkpoint offline. Obtain independent missions, ground truth and hard negatives.|Re-run [evaluation](ml/evaluation/aerial.json) and video controls. No automatic dispatch.|
|Citizen, worker, officer and administrator · VERIFIED in demo|Medium. app/page.tsx offered no concise evidence path.|Judge evidence dialog plus existing Hindi and English navigation, QR, keypad simulator, worker proof and audit.|judge.spec.ts checks keyboard dismissal, focus, layout and console. e2e.spec.ts covers role workflows. PSTN and sustained offline field use still need trials.|
|Rain follow-up · PARTIAL|High. scripts/process_rain.py required manual invocation. Asset history lacked review context.|Added retries, civic event status, timer templates, cost estimates and scoped case links. Human review required.|test_civic and test_judge cover reviews and isolation. Verify host restart and duplicate runs in staging.|
|Security · PARTIAL|High. guide.py discarded AI attempt counts with handled provider errors.|Retain only the quota on failed requests. Keep production and guide sessions isolated. Add global provider limits before public scale.|test_judge rollback, test_guide isolation and PostgreSQL policy tests. Rotate previously shared credentials and verify hosted denial paths.|
|Dependency gate · BROKEN|Pillow 13.0.0 flagged by pip-audit, CVE-2026-137940. No fixed version reported. Affected ImageMath divide/modulo is absent from the upload paths.|Keep image format allowlists. Upgrade once patched. No audit suppression.|Require clean pip-audit before release.|

## Local results

41 pytest cases passed. 12 Playwright cases passed. PostgreSQL policy checks, adapter workflow, TypeScript, ESLint, Ruff E9/F, production build and browser dependency audit passed. The Python advisory gate remains open.

## Reproduction

See [measurements](docs/BENCHMARKS.md) and [source manifest](docs/sources.json). Run the README checks. PostgreSQL adapter tests simulate Auth and Storage HTTP. Browser runs use a virtual camera and disabled Gemini. The scenarios test connected steps in separate sessions, not one live municipal transaction.

For a dedicated Linux host, install scripts/nagar-rain.service and .timer under /etc/systemd/system with the application and venv under /opt/nagar, service user nagar and a protected /etc/nagar/server.env. Enable the timer only after staging approval. The service logs attempt state in civic_events and retries twice. On database outage only the host journal is available. No timer or migration applied to production.
