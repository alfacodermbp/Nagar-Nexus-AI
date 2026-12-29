# Nagar Nexus AI · PS04 readiness review

This is an engineering assessment for a controlled hackathon demonstration. Scores express judgment, not competition odds. No live city pilot was conducted.

| Dimension | Initial | After retest | Evidence and remaining risk |
| --- | ---: | ---: | --- |
| GIS and spatial planning | 13/15 | 13/15 | Map, scenario overlays, weather and route tests. Confirm ward boundaries and closures with the city. |
| Waste routing and bins | 12/15 | 13/15 | Registered test reading created a job and alarm. Missing key and duplicate readings were rejected. Fleet capacity requires operator confirmation. |
| Drone telemetry and vision | 10/15 | 12/15 | Real garbage clip exercised the camera. Six controlled scenes exercised independent drafts and role privacy. Physical drone and field detection reliability remain unverified. |
| Smart Transit | 6/15 | 10/15 | Authorized import fixture, skipped stops, missing feed and stale arrival tests. No Kanpur operator feed is connected. |
| Citizen grievance workflow | 12/15 | 14/15 | Photo intake, assignment, proof and resolution on isolated PostgreSQL. Hosted accounts were not used for a new production complaint. |
| Usability and inclusion | 7/10 | 9/10 | Direct portal selection, role-preserving switch, mobile review, voice, keypad and offline worker tests. No independent usability study. |
| Reliability and access | 7/10 | 9/10 | Production build, lint, role denials, database and provider checks. Browser storage may be cleared on shared devices. Rotate previously disclosed secrets before release. |
| Evidence of impact | 2/5 | 2/5 | Repeatable demonstrations. Pilot outcomes are still unknown. |
| **Total** | **69/100** | **82/100** | **Ready for a controlled demo. Municipal rollout needs validation.** |

## Findings and retests

1. The original mode switch selected citizen for every role. Switching now opens the corresponding sign-in screen. The test exercises all four choices and switches from officer demo to officer sign-in. Actual access still requires the assigned account.
2. The first local browser pass failed two logins because the presence of Auth settings was mistaken for hosted storage. The client now checks hosted capability. The next pass completed 14 tests. The expanded suite completed 16.
3. A 30-second camera lockout and five-item queue discarded potential evidence. The camera now compares samples and retains separate drafts. Six generated scenes were captured, one discarded, and five recovered after returning to the original role. A separate garbage video tested new case creation. This does not establish detection accuracy for all materials.
4. Two retained synthetic cases were identified by read-only inspection. They are excluded from operational case views by ID, status and marker. No historic records were deleted. The current operational case query returned zero. No schedule was imported.
5. The former PostgreSQL test expected alerts even without transit service. After removing sample fallback, the test was corrected to assert an empty inbox until authenticated bin telemetry arrives. Camera intake, four before images, one after image, status changes and evidence access passed on disposable PostgreSQL using test Auth and Storage responses.

## Release gates

- Rehearse the [three-minute demo](FINAL_SUBMISSION.md) with authorized footage. Avoid recording private dashboards or credentials.
- Confirm each live role with its own account in staging. Ensure geolocation, signed photos and permissions work across devices. Check that a new issue in Actual data never appears in Demo data.
- Obtain licensed Kanpur GTFS and optional GTFS-Realtime from the operator. Use the GTFS mode in scripts/ps04.py with server-only import credentials. Confirm time zone, freshness, cancellations and vehicle positions before claiming live arrivals.
- Verify fleet IDs, routes and device ownership with the city. Run a small consented pilot and measure median minutes to assignment, verified closure time, missed piles and duplicate drafts.
