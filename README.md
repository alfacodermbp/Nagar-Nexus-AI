<div align="center">
  <img src="apps/web/public/mark.svg" width="56" alt="">

# Nagar Nexus AI

**From a blocked drain to a verified cleanup in Kanpur**

Hack Uttar Pradesh · PS 04 · Spatial Web & Smart Civic Infrastructure

[**Open the live demo**](https://nagar-nexus-ai.vercel.app/) · [**Watch the 3-minute film**](https://nagar-nexus-ai.vercel.app/ps04-tour.mp4) · [Screenshot gallery](docs/screenshots/README.md) · [Run locally](#run-on-windows)
</div>

[![Watch the three-minute Nagar Nexus AI film. Which drain should we clear first?](docs/screenshots/tour-cover.jpg)](https://nagar-nexus-ai.vercel.app/ps04-tour.mp4)

[Download MP4 · 1080p](https://raw.githubusercontent.com/alfacodermbp/Nagar-Nexus-AI/main/apps/web/public/ps04-tour.mp4) · [Chapters and credits](docs/FINAL_SUBMISSION.md) · [Try it step by step](docs/DEMO_SCRIPT.md)

A resident reports waste near a drain. An officer needs to know which roads might close when it rains, who can get there and whether the cleanup worked. Nagar Nexus connects those decisions through a single case ID, from the first photo to the resident’s review.

**Try it without signing in.** Choose a portal or search for a feature such as `drone`, `transit` or `schedule`. Switch roles in the same tab to follow the same case. **Back to home** ends the session. The public demo uses isolated sample records for up to 90 minutes. Use staged evidence only.

## Which drain should a crew clear first?

Open the [storm simulation](https://nagar-nexus-ai.vercel.app/#storm) and select **Test an 85 mm storm**. Compare the roads in coral before and after cleanup.

[![At 85 mm of rain the model shows 53 closures before cleanup and 22 after, with access to both sample hospitals restored](docs/screenshots/storm85.png)](https://nagar-nexus-ai.vercel.app/#storm)

In this scenario, reducing starting blockage from 55% to 15% leaves **31 fewer road segments closed**. Both sample hospitals become reachable from the depot. The map uses Kanpur geography and a simulated road grid. These results describe the model only. [See assumptions and data sources](docs/DATA_PROVENANCE.md).

## Follow a case across four portals

| Portal | What to try |
| --- | --- |
| [Citizen](docs/screenshots/citizen.png) | Choose **Report an issue**. Mark a location, describe the issue by voice or text, add photos and save the case ID. |
| [Municipal Officer](docs/screenshots/desk.png) | Find the ID in **Cases**, review the evidence, verify the report and assign a worker and vehicle. |
| [Field Worker](docs/screenshots/worker.png) | Open the assignment, check **Route**, start the job and attach a different cleanup photo. |
| [Government Administrator](docs/screenshots/insights.png) | Open **Insights** to compare ward scores. Check vehicle availability under **Admin**. |

Return to **Officer** to review the proof and request **Citizen Verification**. As **Citizen**, open **Track complaint** and confirm the fix or dispute it. To skip data entry, open sample case **KN-203** at the verification step.

| Citizen · Report an issue | Officer · Review the queue |
| --- | --- |
| [![Voice, text and photo reporting with a map pin](docs/screenshots/report.png)](docs/screenshots/report.png) | [![Case filters, assignments and mapped reports](docs/screenshots/desk.png)](docs/screenshots/desk.png) |

## Inspect, plan and verify

| Inspect with AI | Plan a cleanup |
| --- | --- |
| [![Drone Intelligence flags a possible garbage pile in an uploaded video](docs/screenshots/detection.png)](docs/screenshots/detection.png) | [![FutureLab plan results and simulated routes](docs/screenshots/compare.png)](docs/screenshots/compare.png) |
| **Drone Intelligence** lets an officer review a flagged frame before linking evidence. The [licensed clip](docs/FINAL_SUBMISSION.md#footage-and-limits) shows waste on the ground. The model flags the scene and leaves the material for human review. | **FutureLab** compares six strategies under the same constraints. Check coverage, cost, travel and deferred jobs before assigning a crew. |

| Smart Transit | Collection schedule |
| --- | --- |
| [![Simulated buses, route map and arrivals in Kanpur](docs/screenshots/bus.png)](docs/screenshots/bus.png) | [![Ward pickup times and collection points](docs/screenshots/schedule.png)](docs/screenshots/schedule.png) |
| Check a stop, plan a direct trip and explore a modeled disruption. Bus locations and arrivals are simulated. | Select a ward to see sample pickup times and recorded visits. Officers can also review bin readings and routes. |

[See mobile views and all screenshots](docs/screenshots/README.md) · [Chapter guide](docs/FINAL_SUBMISSION.md)

<details>
<summary><strong>More workflows, evidence and limits</strong></summary>

### Field operations

- **Storm desk** ranks drains using recent rainfall, nearby reports within 350 m and prior failures. Open a recommendation to check affected routes and assign an inspection. Use **Rain checks** to follow up.
- **Smart bins** lets you simulate a 92% reading, verify the report and assign a worker. After cleanup, simulate 15% and select **Verify empty bin** on the case. An officer confirms the low reading before closure.
- **Street routes** plans round trips from a depot on directed OpenStreetMap roads. Select verified jobs or start with the first 12 eligible jobs by priority. Check unscheduled stops, gaps to the nearest road and vehicle capacity in stops. Assign trucks manually. The snapshot lacks live closures, turn restrictions and truck clearance.
- **Rescue** compares no action, the oldest feasible drain and a recommended visit. The score tracks restored links on an 84-link model grid. It cannot estimate flood depth or certify safe passage.
- **CityGraph** traces dependencies between a report, drains and nearby services. **Citizen Grievances** shows backlog, response times and reporting channels. **Alert Center** records acknowledgement, assignment and resolution. External sends are off by default.
- **Phone Services** simulates a bilingual keypad. A resident can report, check a reference and confirm or dispute a cleanup. Calling a real number requires a separate integration.

[PS 04 field guide](docs/PS04.md) · [Device setup](docs/API_SETUP.md#field-devices) · [Benchmarks](docs/BENCHMARKS.md) · [Algorithms](docs/ALGORITHMS.md)

### Camera and voice

Citizens can open **Drone & webcam**. Officers can use **Command Center → Drone Intelligence**. Only use authorized footage. Sampled frames go to the Python server for analysis. Review the scene, material and location before filing. A scene flag needs human review. Object boxes appear only for detections with location information.

With [Gemini configured](docs/API_SETUP.md), allow analysis, confirm the issue pin and enable **Auto-submit** if desired. Speak in Hindi or English using a supported browser, or upload an MP3 or WAV up to 3 MB. Unclear recordings stay in review. You can always type a report.

Browser dictation uses the browser’s speech service. Uploaded audio goes to Gemini for classification and is omitted from the case record. With consent, Gemini assesses the attached photos together. Keep faces and personal details out of evidence.

[Camera evaluation](ml/evaluation/region_trial.json) · [Evidence workflow and limits](docs/AUTH_CAMERA_RELEASE.md) · [Training provenance](ml/datasets/README.md)

</details>

## Developer guide

[Architecture](docs/ARCHITECTURE.md) · [API setup](docs/API_SETUP.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](SECURITY.md) · [Implementation status](IMPLEMENTATION_STATUS.md)

## Run on Windows

From the repository root, use Python 3.12 and Node 24 or 26. The tested environment used Python 3.12.10, Node 26.13 and Chrome. On first install only, if no .env exists, copy .env.example to .env. Set APP_ENV=demo. No cloud account is needed.

~~~powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r services/api/requirements.txt
npm.cmd --prefix apps/web ci
$env:APP_ENV="demo"
$env:NEXT_PUBLIC_API_BASE_URL="http://127.0.0.1:8000"
npm.cmd --prefix apps/web run build
.venv/Scripts/python -m uvicorn main:app --app-dir services/api --port 8000
~~~

Start the UI from a second terminal at the same root.

~~~powershell
npm.cmd --prefix apps/web run start -- -H 127.0.0.1
~~~

Open [localhost](http://127.0.0.1:3000/) and choose a portal. Keep both servers on loopback. Use a separate Supabase project for testing private records.

<details>
<summary><strong>Architecture, configuration, testing and operational notes</strong></summary>

## Architecture

~~~mermaid
flowchart LR
  UI[Next.js / React / Tailwind] -->|Session and role| API[FastAPI / Pydantic]
  UI --> SVG[Local SVG twin]
  UI -. optional .-> Mapbox
  API --> Local[(Isolated SQLite session)]
  Local --> Registry[(Local or hosted session store)]
  API -. staging .-> Auth[Supabase Auth]
  API -. staging .-> DB[(PostgreSQL / PostGIS)]
  API --> Engine[NetworkX and OR-Tools]
  API -. consent .-> Gemini
  API -. forecast .-> OpenMeteo
~~~

- **apps/web** houses role-aware portals, Motion, Recharts, Lucide, layer toggles, route playback and print layouts.
- **services/api** owns identity, access control, image sanitization, duplicate suggestions, state transitions, scoring, simulation and routing. OpenAPI is at /openapi.json. Under /api/v1, the public workspace starts with POST /guide. Subsequent requests use a session handle and a demo role. The API filters cases by role and keeps changes in the temporary workspace. POST /guide/end ends the session. Private records use a separate authorization path.
- **supabase** includes the staging migration, sample geography and policy assertions. **tests**, **scripts**, **docs**, **datasets** and **.github/workflows** hold verification and operational notes.

## What the simulation means

Each missed pickup adds six waste points. Each active case adds two. Cleanup reduces capped waste. A blocked-drain report adds five obstruction points and waste contributes 35% of its score. Drain clearing then reduces obstruction. Rain in mm scales the resulting susceptibility by rainfall / 100 times (35 + 0.8 × obstruction), capped at 100. Synthetic edge thresholds and forced closures remove roads. Two facility nodes are checked for connectivity from the depot. Exposure uses 0.09 km² per closed segment. These heuristics cannot establish flood depth, emergency accessibility or a calibrated probability.

NetworkX computes least-cost paths including a risk penalty. OR-Tools plans tours for up to 80 active stops with unit loads, one worker per vehicle, higher penalties for skipping urgent cases, a shared return deadline, 18 km/h, four minutes per stop and a 400 ms solve budget. Fuel assumes 6 km/L. Baseline uses a single unconstrained tour newest first. Compare coverage before comparing distances. Snapping, coincident stops and disconnected components can yield zero distance or no feasible trip. A plan still requires manual assignment.

The prototype cleanliness index combines completed assigned work (30%), resolved non-rejected cases (25%), cases without unresolved waste (20%), cases without suspected repeats (15%) and cases outside illegal dumping (10%). The last four denominators use non-rejected cases. No assigned tasks means insufficient data. This is a complaint-based proxy. Score snapshots are recorded on transitions.

## Configuration and staging

Use ignored root .env for the API and apps/web/.env.local for Next.js. Leave optional values absent when unused. Restart after API changes and rebuild for public frontend changes.

| Setting | Purpose |
|---|---|
| APP_ENV | demo for SQLite, hybrid for split local and hosted sign-in, production for hosted only |
| GEMINI_API_KEY, GEMINI_MODEL | Server only. Default model gemini-3.1-flash-lite. Manual review if absent or rejected |
| NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN | Optional origin-restricted public map token for the pitched Mapbox view |
| NEXT_PUBLIC_API_BASE_URL | Backend origin without trailing slash or /api/v1 |
| ALLOWED_ORIGINS | Comma-separated exact browser origins |
| SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | Server verification through Supabase Auth |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Browser configuration for private authentication integrations |
| DATABASE_URL | Restricted server PostgreSQL login with TLS |

The running API uses the signed-in user token for private Storage. Leave SUPABASE_SECRET_KEY empty at runtime. Only the optional fresh-project bucket provisioning helper uses an administrative key.

1. In an isolated Supabase project, apply every supabase/migrations SQL file in number order as owner, optionally supabase/seed/demo.sql, then supabase/policy_test.sql. Enable PostGIS in extensions. Create a private nagar-evidence bucket accepting only image/jpeg up to 4 MiB. Create a dedicated login through secure administration, grant nexus_api membership and database connection rights. Keep the nagar schema private. Set up email Auth and confirmation URLs. Sign in once to create a citizen profile. An authorized database owner must bootstrap the first admin by updating nagar.profiles.role for the verified account UUID.
2. For the live layout, use the repository root and [vercel.json](vercel.json). The API handles /api/* on the same domain. Next.js serves other requests and checks readiness with the service binding. See [deployment instructions](docs/DEPLOYMENT.md).
3. Keep the public demo isolated. Before accepting resident data, provide a separate authenticated entry point, verify storage access and role enforcement, and complete the [security checks](SECURITY.md).

## Verification

~~~powershell
.venv/Scripts/python -m pytest -q
$env:Path="$PWD\.venv\Scripts;$env:Path"
Set-Location apps/web
npm.cmd run lint
npm.cmd run typecheck
$env:NAGAR_E2E="1"
npm.cmd run build
npm.cmd test
~~~

Chrome tests launch isolated servers on ports 3021 and 8021. Test screenshots use staged fixtures and are separate from the [live gallery](docs/screenshots/README.md). Some older scenarios target earlier portal controls. See [implementation status](IMPLEMENTATION_STATUS.md) for outstanding validation.

## Sources and next steps

The [data inventory](docs/DATA_PROVENANCE.md) distinguishes Kanpur street geometry from the fictional case network and sample schedules. Optional [Open-Meteo](https://open-meteo.com/) daily precipitation uses Kanpur local time and a 15-minute cache under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mapbox attribution stays in its renderer. Field validation still requires operator data, surveyed drainage and observed closures.

## Integration checks

In the repository root run the following commands with the virtual environment installed.

~~~powershell
.venv/Scripts/python scripts/verify.py
.venv/Scripts/python scripts/verify.py --live
$env:Path="$PWD\.venv\Scripts;$env:Path"
$env:NAGAR_LIVE_TESTS="1"
npm.cmd --prefix apps/web test
~~~

The first command scans tracked files, Git history, application logs and the built client. The second contacts configured services, including a Gemini request with a generated blank image. The last command enables optional browser tests that require Chrome, a compatible build, Mapbox, Supabase and network access. Earlier sign-in tests target a different gateway.

Hosted builds use APP_ENV=production and require the scoped database connection for temporary sessions. Never expose the local test instance.

## Hosted database verification

The linked Kanpur project has a private nagar schema. Its dedicated runtime login has NOINHERIT and explicitly assumes nexus_api within each transaction. Keep the runtime connection string in the ignored root .env. Never run the migration helper with this login. The helper is for a new, unversioned project with a separate migration owner. The linked project uses Supabase migration history.

The upload handler normalizes images to JPEG and records a permit for a random path and the current user. This permit expires in two minutes. On success the API replaces it with a case reference in the same transaction as the status update. Storage policies check case visibility. Opening a photograph creates a 60-second signed URL. Reopen photographs to get another link. Older cleanup objects that were superseded require separate retention cleanup.

Local SQL checks run in a disposable PGlite instance with the experimental PostGIS extension used only for testing. They create mock Supabase schemas, exercise the migrations and test the PostgreSQL adapter using simulated Auth and Storage HTTP.

~~~powershell
$env:PYTHON=(Resolve-Path .venv/Scripts/python.exe).Path
Set-Location tests/postgres
npm.cmd ci
npm.cmd test
node adapter.mjs
~~~

## Field work and copilot

Open assigned jobs online as a worker before leaving coverage. Start work, attach a cleanup image and complete the case offline. Keep the same tab open until the pending counter clears. Reconnect to trigger ordered replay or use Sync updates. The server checks visibility and valid transitions. If a case changed, verify the server state before discarding local work. The encryption key lasts for the tab session. Closing the tab can lose unsynced work. For overnight work, open Offline pack before leaving coverage, enter a separate 12+ character passphrase, then Save pack. Open Offline desk for persistent edits. Reopen offline on the same browser and unlock with the same passphrase. When online, sign in as the same worker, choose Restore pack, Sync updates, confirm the server status and Clear pack. One encrypted pack per browser. Do not work on the same jobs in two queues. Browser storage can be cleared or evicted. The guided trial uses the tab queue only.

Officers and workers can open a case and tap the map to choose a road origin or use GPS. Workers can share location while viewing assigned work. Officers see active devices under Field GPS. Insights includes a three-day river forecast. [Data sources](docs/DATA_PROVENANCE.md) explain geographic coverage and simulation limits.

Copilot answers questions about visible cases, ward counts, urgency and overdue work. Officers can set a budget and rainfall for a read-only dispatch comparison. Enable Gemini to classify the typed question. Case records stay on the server. Local rules handle missing credentials and provider failures. Follow-up questions inherit the ward until cleared.

</details>

## Credits and submission notes

[Hack Uttar Pradesh PS 04 and event rules](https://unstop.com/hackathons/hack-uttar-pradesh-2026-riwa-creatives-1817499/amp). This is a civic prototype for evaluation, independent of municipal services. The team should verify its participation dates with the organizers. The repository history is retained.

- UI and testing use [Next.js](https://nextjs.org/), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Lucide](https://lucide.dev/), [Tailwind CSS](https://tailwindcss.com/), [Motion](https://motion.dev/), [Recharts](https://recharts.org/) and [Playwright](https://playwright.dev/). [Web manifest](apps/web/package.json).
- Services use [FastAPI](https://fastapi.tiangolo.com/), [Pydantic](https://docs.pydantic.dev/), [Psycopg](https://www.psycopg.org/), [PostGIS](https://postgis.net/), [Supabase Auth and Storage](https://supabase.com/), [NetworkX](https://networkx.org/), [OR-Tools](https://developers.google.com/optimization), [Python](https://www.python.org/), [SQLite](https://sqlite.org/) and [Vercel](https://vercel.com/). [Runtime dependencies](services/api/requirements.txt).
- Model training and media processing use [PyTorch](https://pytorch.org/), [NumPy](https://numpy.org/), [Pillow](https://python-pillow.org/), [OpenCV](https://opencv.org/), [pyvirtualcam](https://github.com/letmaik/pyvirtualcam) and [FFmpeg](https://ffmpeg.org/). Telemetry and transit adapters support [pymavlink](https://github.com/ArduPilot/pymavlink) and [GTFS Realtime](https://gtfs.org/).
- Optional integrations include [Gemini](https://ai.google.dev/), [Mapbox](https://www.mapbox.com/), [Open-Meteo](https://open-meteo.com/), [OpenStreetMap](https://www.openstreetmap.org/copyright) and [DataMeet](https://datameet.org/). See [data attribution](docs/DATA_PROVENANCE.md) and [API setup](docs/API_SETUP.md).
- Camera ingestion, edge processing and event separation were informed by [OpenVisualCloud Smart-City-Sample](https://github.com/OpenVisualCloud/Smart-City-Sample) and the [smart-city topic](https://github.com/topics/smart-city). The project uses its own code and generated recording. [TACO](https://github.com/pedropro/TACO) informed the optional importer. [Training provenance and rights](ml/datasets/README.md).
