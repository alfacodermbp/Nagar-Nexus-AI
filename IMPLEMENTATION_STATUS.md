# Implementation status

## PS 04 release

The [coverage matrix](README.md#ps-04-coverage) and [operational limits](docs/PS04.md) distinguish measured behavior from simulations. The public guided demo supports all four roles. Migration 008 adds private camera sessions, samples and reviewed findings. See [model limitations](ml/README.md) and [worker behavior](docs/PS04.md). Migration 006 adds 16 private tables with RLS, device and event spatial indexes and a ward-aware evidence rule. Existing demo credentials stay local. The public preview uses generated timetables. The officer simulator and keypad are available in the public guided trial.

Verified locally with 27 Python tests, PostgreSQL migration and policy checks, the adapter round trip, TypeScript, lint, production build and five Playwright scenarios. Physical telemetry, live GTFS, PSTN calls and external deliveries remain unverified. Review SECURITY.md before handling sensitive data.

## Upgrade matrix

|Area|Status|Boundary|
|---|---|---|
|Storm Desk and guided trial|Local Chrome|Known seeded accounts, isolated database per launch|
|CityGraph and Pulse|Implemented|Synthetic dependencies and cell counts|
|FutureLab|Implemented|Six alternatives, no hydraulic calibration|
|Equity|Implemented|Ward demand floor, no social vulnerability data|
|Replay|Implemented|Case history only|
|Evidence|Partial|Human review and exact file comparison, no forensic proof|
|Hosted workflow|Passed across multiple sessions|KN-7889DAA2 reached Resolved via the real API. Both JPEGs loaded through signed links and unsigned requests failed. Temporary officer and worker grants revoked. Hosted transitions used the API, browser testing used seeded data|
|Offline queue and copilot|Passed|Encrypted recoverable field pack plus tab queue, reconnect sync, opt-in Gemini intent and local scoped queries|
|Public deployment|Pending|No remote configured|

## Verified locally
- [x] Repository, local SQLite persistence and four role portals. Twelve pytest tests pass. The test suite uses an isolated database and real HTTP handlers.
- [x] Chrome Playwright test passes on the Next.js production build. Mobile citizen submission, desktop review and simulation, approval, mobile worker photo, officer verification, citizen resolution, media retrieval, ward insights, updates and admin log. One local navigation measured 242 ms.
- [x] Negative API tests include invalid images and coordinates, role injection, cross-account access, expired tokens, unsupported transitions, duplicates, disconnected roads, missing vehicles, excessive rain, forecast failure and Gemini timeout.
- [x] Gemini 3.1 Flash Lite returned schema-valid Unknown on a synthetic blank square. No real-world recognition benchmark. Open-Meteo returned a Kanpur daily forecast.
- [x] Next.js build, strict TypeScript and ESLint passed. npm production dependency audit reported zero known vulnerabilities in this run.
- [x] Local URLs responded. Desktop and mobile screenshots in docs are from the browser test.

## Implemented with incomplete verification
- [ ] Optional GPS, dictation, light mode, print to PDF, CSV, dispute and reopen flows need individual acceptance tests.
- [ ] Supabase Auth is configured. Hosted sign-in uses in-memory refresh. PostgreSQL, PostGIS and a private JPEG bucket are provisioned. Hosted signed-in verification is summarized above. Mapbox style, live marker rendering and offline fallback passed in Chrome.
- [ ] Docker configuration, CI and public deployment have not run. Docker was unavailable. No public deployment. No Lighthouse run.

## Remaining production work
- [ ] Extend ward scoping to multi-city governance. Add attachment versioning, full pagination, managed retention and independent queues.
- [ ] Replace illustrative network, wards, hospitals, hazards and schedules with licensed validated data. OSM street routing and historical ward lookup are implemented. No elevation pipeline or historical ML training. Model outputs and vehicle playback are simulated.
- [ ] Distinguish collection rounds from complaint tasks, implement live dispatch ETA and independent schedule compliance, configurable automatic escalation, real-time updates and human-approved assignment of whole tours.
- [ ] Add public anonymized clusters, dedicated text and evidence comparison services, AI summaries, officer correction of machine labels, richer interactive demo guidance. Current approval uses manual priority and notes. PDF uses browser print.
- [ ] Expand frontend unit, accessibility, concurrency, hosted database and security coverage. No claim of production readiness.

## Provider integration follow-up

- [x] Live Mapbox basemap, Kanpur forecast and Gemini structured assessment persisted in an isolated test database.
- [x] Supabase project URL and key parity, Auth settings and unauthenticated user rejection. Preview role isolation tested with mocked verified identity.
- [ ] Additional production acceptance needs an approved test tenant. The hosted case above already passed.


## Hosted infrastructure

- [x] Applied the core, evidence and per-user Storage migrations to the connected project. Installed PostGIS in extensions. Seeded only four demonstration wards, schedules and three vehicles.
- [x] Private JPEG bucket verified at 4 MiB. RLS enabled on 19 Nagar tables. Direct browser grants and API audit deletion checked. Restricted runtime login verified over TLS using the session pooler.
- [x] Twelve backend tests, local PostGIS migration and policy tests, mock-provider PostgreSQL round-trip, production build, lint, typecheck and Chrome response workflow passed. The local Chrome workflow uses demo accounts and synthetic evidence. Hosted verification is separate.
- [x] Local hybrid mode supports both the SQLite demonstration and hosted email login. The two stores remain separate. Never run hybrid mode publicly.
