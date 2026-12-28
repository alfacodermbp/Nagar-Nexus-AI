<div align="center">
<img src="apps/web/public/mark.svg" width="64" alt="Nagar Nexus">

# Nagar Nexus AI

**Which drain should Kanpur clear before the next storm?**

Hack Uttar Pradesh · PS 04 · Sanitation and road access

[Watch the captioned tour](https://nagar-nexus-ai.vercel.app/ps04-tour.mp4) · [Open live site](https://nagar-nexus-ai.vercel.app) · [Try the demo](#try-the-demo) · [Run locally](#run-on-windows) · [Free API setup](docs/API_SETUP.md) · [Deployment](docs/DEPLOYMENT.md) · [Data sources](docs/DATA_PROVENANCE.md)
</div>

![Kanpur rainfall scenario and report entry points](docs/review/page-1440x900.png)

A missed pickup can leave waste in a drain. During heavy rain, a blocked drain can interrupt access to a hospital. Nagar Nexus connects the report, the crew assignment and the cleanup evidence so a city team can compare the consequences of acting now or waiting.

## Field operations

[Officer dashboard](docs/field-storm.png) · [Device setup](docs/API_SETUP.md#field-devices)

Choose **Launch demo → Officer**. Try the three actions above the case filters.

* **Storm desk** → Assess risk. Open a drain to see the score. Follow the recommended case into inspection, review the affected bus routes and assign a crew. Follow up under Rain checks. Reports within 350 m, previous failures and rainfall drive this screening score. The road recovery comparison uses the scenario grid.
* **Smart bins** → simulate 92%. Open the new report, review, verify and assign it. As Worker, complete it with a sample photo. As Officer, simulate 15% after completion. Reopen the case card and select Verify empty bin. An officer must confirm the new low reading before closure.
* **Street routes** → select verified jobs, set a depot and plan. Each truck returns to the depot via directed OpenStreetMap roads. The first 12 eligible jobs are considered by priority unless selected manually. Capacity is measured in stops. Inspect off-road snap gaps, unserved jobs and the comparison against separate round trips. Select a stop to manually assign the suggested truck. Replan when availability changes.

These are decision aids. The road snapshot lacks live closures, turn restrictions and truck clearance. Check before dispatch. Emissions estimates use editable example inputs. Fill time is a linear projection of recent sensor readings. Neither is a measured saving.

## Role walkthrough

Choose **Launch demo** to try four isolated roles. Use sample images only. The Hindi toggle covers portal selection and core citizen actions. Advanced tools use English.

1. **Citizen** → **Scan infrastructure QR** → enter `DEMO-001`. Review the drain history, download its QR or report an issue. Use **Check nearby reports** before submitting. Sharing is optional.
2. **Officer** → **Rescue**. Compare no action, the oldest feasible drain and a recommended single visit. Review the case and assign a worker. A suspected duplicate needs a reason before separate dispatch.
3. **Worker** → open the assignment and submit cleanup proof. **Officer** → **Rain checks** → simulate 35 mm. Return as the worker with a different inspection photo. The officer can request another photo, confirm clearance or reopen at high priority. Citizens confirm resolution.
4. **Administrator** → **Performance** for ward comparisons, recurring failures, audit history and recorded pickups. Service categories stand in for departments until an official roster is supplied.

**All tools** searches permitted cases, services, schedules, assets, notices and transit. Use arrow keys and Enter. The rescue model estimates access on a simulation grid. Its risk reduction is the share of 84 grid links restored. It does not predict flood depth.

## PS 04 coverage

[Open the public transit simulation](https://nagar-nexus-ai.vercel.app/#city-preview) · [Judge walkthrough](docs/DEMO_SCRIPT.md) · [API and architecture](docs/PS04.md) · [Benchmarks](docs/BENCHMARKS.md)

| Challenge | Working path | Evidence and limits |
| --- | --- | --- |
| Spatial web | Kanpur map, CityGraph dependencies and rainfall controls | OSM geography with a modeled closure grid |
| Waste routing | FutureLab, equity floors, officer assignment and offline cleanup | [Six-strategy comparison](docs/lab.png) |
| Nexus Sky | Passive telemetry, mission playback, frame inference, case-linked evidence and staff alarms | [Camera review](docs/ps04/camera.png) |
| Nexus Transit | Schedule and realtime import, stop search, arrivals, headways and detours | [Synthetic bus routes](docs/ps04/transit.png) |
| Nexus Setu | Bilingual keypad, reference and PIN lookup, confirmation or dispute | [Local phone simulator](docs/ps04/setu.png). PSTN opt-in |
| Nexus Signal | Ward and access channel counts, SLA, resolution percentiles and clusters | [Officer analytics](docs/ps04/signal.png) |
| Nexus Alert | Review, assignment, escalation, resolution and delivery trail | [Internal inbox](docs/ps04/alert.png). External sends off by default |

![Inspection fleet and linked officer review](docs/ps04/sky.png)

## Sky camera and hazard review

**Try scene review** in [Nagar Nexus](https://nagar-nexus-ai.vercel.app). Choose Launch demo, Officer, Command Center, Drone Intelligence and Webcam. Leave Civic issues selected. With permission to share the scene, start analysis. Hold a photo steady or point the camera at an issue. Scan now takes another sample.

The server sends up to four automatic samples per run to Gemini and one per manual scan. The demo has ten shared AI requests. Review prompts cover garbage piles, overflowing bins, blocked drains and waterlogging. Verify them before acting. The app does not save these samples to a case or dispatch crews. See the [Indian footage evaluation](ml/evaluation/INDIA.md) for separate offline experiments.

The camera preview runs independently of server inference. The [real-data experiment](ml/evaluation/FIELD.md) evaluates four additional hazards. Those candidates remain offline because of false alerts and missed blockages.

![Camera analyzing the recorded synthetic red can in the judge sandbox](docs/ps04/camera.png)

Launch demo → Administrator → Command Center → Drone Intelligence. Run simulation, enable sound, then start analysis. Wait for three matching frames. Acknowledge the suspected litter alert and inspect the crop before linking evidence. For a full walkthrough see [PS 04](docs/PS04.md). The [training run](ml/README.md) supports a staged red can only. The browser plays synthetic footage while the Python model evaluates each sample. No claim of real-world detection accuracy or physical flight is made.

## Try the demo

On the preview branch, choose **Launch demo → Judge evidence**. Each step switches roles within the same temporary session. The three-minute tour covers a QR grievance, drone review, GIS risk, transit disruption, pre-storm intervention, waste routing, worker proof and government oversight. No dispatch or phone calls are sent. See [verification status](IMPLEMENTATION_STATUS.md), [measurements](docs/BENCHMARKS.md) and [source manifest](docs/sources.json).


On the [live site](https://nagar-nexus-ai.vercel.app), move the rainfall slider to explore a modeled scenario. Use Citizen portal to register or sign in through Supabase. Hosted reports persist.

Open [the live app](https://nagar-nexus-ai.vercel.app) and select **Launch demo**. Use sample photos. The guide lets you switch roles without creating accounts.

1. **Citizen** — Open Report and describe a blocked drain. Add up to four photos, check the pin and submit. Copy the case ID.
2. **Officer** — Verify the report in Cases. Explore CityGraph and compare interventions in FutureLab. Change rainfall and budget, then assign a crew.
3. **Worker** — Start the job and attach a different cleanup photo. Try disconnecting, completing the job and reconnecting in the same tab.
4. **Officer and citizen** — Review the evidence, confirm resolution and inspect the event trail in Replay.

~~~mermaid
flowchart LR
  A[Voice, text or photos] --> B[Citizen report]
  B --> C[Officer verification]
  C --> D[Compare dispatch plans]
  D --> E[Assign a worker]
  E --> F[Cleanup evidence]
  F --> G[Review and resolution]
  G -->|Reopen| C
~~~

## What makes it different

| Compare interventions | Follow the work |
| --- | --- |
| ![FutureLab plan comparison](docs/lab.png) | ![Officer command center](docs/command.png) |
| Compare six strategies under crew, budget and shift limits. | Inspect a case, assign responsibility and check the outcome. |

In the [seeded benchmark](docs/BENCHMARKS.md), both plans covered six jobs. Oldest-first cost ₹2,716 and traveled 48.52 km. The optimized plan cost ₹2,532 and traveled 41.20 km. These are simulation results. The Kanpur map uses real geography, while closures, service impacts and demo cases are modeled. This project does not dispatch municipal crews.

### Speak a report

With [Gemini configured](docs/API_SETUP.md), allow AI analysis, confirm the issue pin and enable **Auto-submit** if desired. Speak in Hindi or English using a supported browser, or upload an MP3 or WAV up to 3 MB. An unclear recording stays in review. You can always type a report.

Browser dictation uses the browser's speech service. Uploaded audio goes to Gemini for classification and is omitted from the case record. With consent, Gemini assesses the attached photos together. Keep faces and personal details out of evidence.

<p align="center">
<img src="docs/voice.png" width="30%" alt="Citizen report with two sample attachments">
<img src="docs/worker.png" width="30%" alt="Field worker view">
<img src="docs/resolved.png" width="30%" alt="Cleanup review">
</p>

[Three-minute walkthrough](docs/DEMO_SCRIPT.md) · [Architecture](docs/ARCHITECTURE.md) · [Algorithms](docs/ALGORITHMS.md) · [Security](SECURITY.md) · [Implementation status](IMPLEMENTATION_STATUS.md)

## Run on Windows

From the repository root, use Python 3.12 and Node 24 or 26. The tested environment used Python 3.12.10, Node 26.13 and Chrome. On first install only, if no .env exists, copy .env.example to .env. Set APP_ENV=demo. No cloud account is needed.

~~~powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r services/api/requirements.txt
npm.cmd --prefix apps/web ci
npm.cmd --prefix apps/web run build
.venv/Scripts/python -m uvicorn main:app --app-dir services/api --port 8000
~~~

Start the UI from a second terminal at the same root.

~~~powershell
npm.cmd --prefix apps/web run start -- -H 127.0.0.1
~~~

Open [the demo](http://127.0.0.1:3000) or [API docs](http://127.0.0.1:8000/docs). Use the prefilled profiles citizen, officer, worker and admin. The demo password is `Kanpur!2026`. Additional accounts worker2 and worker3 use the same password. Keep this instance private. To reset, stop the API and run `.\scripts\reset.ps1` to archive the SQLite database before restarting. Alternative setup with Docker installed is `docker compose up --build`. Docker uses its own volume.

## Architecture

~~~mermaid
flowchart LR
  UI[Next.js / React / Tailwind] -->|Bearer REST| API[FastAPI / Pydantic]
  UI --> SVG[Local SVG twin]
  UI -. optional .-> Mapbox
  API --> Local[(SQLite demo)]
  API -. staging .-> Auth[Supabase Auth]
  API -. staging .-> DB[(PostgreSQL / PostGIS)]
  API --> Engine[NetworkX and OR-Tools]
  API -. consent .-> Gemini
  API -. forecast .-> OpenMeteo
~~~

- **apps/web** houses role-aware portals, Motion, Recharts, Lucide, layer toggles, route playback and print layouts.
- **services/api** owns identity, access control, image sanitization, duplicate suggestions, state transitions, scoring, simulation and routing. OpenAPI is at /openapi.json. Use /api/v1/auth/login for demo bearer tokens, /complaints for the role-filtered workspace, /complaints/{id}/status for transitions and /simulation/run for both solves. Routes share the /api/v1 prefix.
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
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Browser sign-in for hosted mode |
| DATABASE_URL | Restricted server PostgreSQL login with TLS |

The running API uses the signed-in user token for private Storage. Leave SUPABASE_SECRET_KEY empty at runtime. Only the optional fresh-project bucket provisioning helper uses an administrative key.

1. In an isolated Supabase project, apply every supabase/migrations SQL file in number order as owner, optionally supabase/seed/demo.sql, then supabase/policy_test.sql. Enable PostGIS in extensions. Create a private nagar-evidence bucket accepting only image/jpeg up to 4 MiB. Create a dedicated login through secure administration, grant nexus_api membership and database connection rights. Keep the nagar schema private. Set up email Auth and confirmation URLs. Sign in once to create a citizen profile. An authorized database owner must bootstrap the first admin by updating nagar.profiles.role for the verified account UUID.
2. On Render use the services/api Dockerfile, production mode, the database connection and server configuration above. Restrict access to staging. Use /api/v1/ready as the readiness endpoint. Configure HTTPS and the web origin.
3. On Vercel choose apps/web as the Next.js root. Configure only public variables. Rebuild, test all account scopes, uploads and denial cases. Complete the [security gates](SECURITY.md) before accepting resident data.

## Verification

~~~powershell
.venv/Scripts/python -m pytest -q
$env:Path="$PWD\.venv\Scripts;$env:Path"
Set-Location apps/web
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
~~~

Chrome tests launch isolated servers on 3021 and 8021, disable Gemini, save a separate ignored database and regenerate screenshots using staged UI captures as test photos. Keep the default API base for this run. The voice scenario simulates speech recognition and model responses to exercise the consent and review controls. See [status](IMPLEMENTATION_STATUS.md) for unverified paths and remaining work.

[Mobile](docs/mobile.png) · [Command](docs/command.png) · [Simulation](docs/scenario.png) · [Worker](docs/worker.png) · [Evidence](docs/resolved.png) · [Insights](docs/insights.png) · [Admin](docs/admin.png)

## Sources and next steps

Original fictional seed network and schedules. Optional [Open-Meteo](https://open-meteo.com/) daily precipitation in Kanpur local time, cached for 15 minutes, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mapbox attribution stays in its renderer. No official municipal data, affiliations or historical training labels are claimed. Next priorities are validating hosted role isolation, importing authorized street and ward geometry, collecting consented historical labels and validating the risk model against field observations.

## Integration checks

In the repository root run the following commands with the virtual environment installed.

~~~powershell
.venv/Scripts/python scripts/verify.py
.venv/Scripts/python scripts/verify.py --live
$env:Path="$PWD\.venv\Scripts;$env:Path"
$env:NAGAR_LIVE_TESTS="1"
npm.cmd --prefix apps/web test
~~~

The first command scans tracked files, reachable Git diffs, top-level application logs and the built client. The second calls provider APIs, including one Gemini request with a generated blank image, and reports missing settings by name. It exits nonzero if any integration is blocked. The last command requires Chrome, a built client, valid Mapbox and Supabase public settings and network access. It checks Mapbox rendering, simulated route overlays, weather, the Supabase login switch, offline fallback and the citizen lifecycle.

Under APP_ENV=hybrid the email sign-in uses hosted Supabase Auth, PostgreSQL and private Storage. The separate seeded role logins stay in SQLite. Use the Citizen portal and select Use Supabase email to open the hosted flow. Under APP_ENV=demo the email option uses Supabase Auth. Verified accounts get a citizen-only local preview in a separate SQLite file derived from the project URL. This database contains no demo staff. Demo dispatch and preview reports are isolated. Use only test data. The demo reset script leaves the isolated email database untouched. Use the normal production configuration and schema for hosted municipal work. Keep DATABASE_URL in the root .env only and use the dashboard connection details with the actual URL-encoded password. Never use a database password placeholder.

See [Mapbox with simulated tours](docs/geography.png). Open-Meteo supplies current temperature, daily min/max from hourly temperatures and daily precipitation. The simulation rounds daily precipitation to whole millimetres. Local fallback geometry and routes are synthetic.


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

[Sample team pricing](http://127.0.0.1:3000/pricing.html) and [Orvo design picker](http://127.0.0.1:3000/orvo/style-explorer.html) are separate design studies. Gather and its prices are illustrative. No subscriptions are charged.


## Credits and submission notes

[Hack Uttar Pradesh PS 04 and event rules](https://unstop.com/hackathons/hack-uttar-pradesh-2026-riwa-creatives-1817499/amp). This is a civic prototype for evaluation, independent of municipal services. The team should verify its participation dates with the organizers. The repository history is retained.

- UI and testing use [Next.js](https://nextjs.org/), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Lucide](https://lucide.dev/), [Tailwind CSS](https://tailwindcss.com/), [Motion](https://motion.dev/), [Recharts](https://recharts.org/) and [Playwright](https://playwright.dev/). [Web manifest](apps/web/package.json).
- Services use [FastAPI](https://fastapi.tiangolo.com/), [Pydantic](https://docs.pydantic.dev/), [Psycopg](https://www.psycopg.org/), [PostGIS](https://postgis.net/), [Supabase Auth and Storage](https://supabase.com/), [NetworkX](https://networkx.org/), [OR-Tools](https://developers.google.com/optimization), [Python](https://www.python.org/), [SQLite](https://sqlite.org/) and [Vercel](https://vercel.com/). [Runtime dependencies](services/api/requirements.txt).
- Model training and media processing use [PyTorch](https://pytorch.org/), [NumPy](https://numpy.org/), [Pillow](https://python-pillow.org/), [OpenCV](https://opencv.org/), [pyvirtualcam](https://github.com/letmaik/pyvirtualcam) and [FFmpeg](https://ffmpeg.org/). Telemetry and transit adapters support [pymavlink](https://github.com/ArduPilot/pymavlink) and [GTFS Realtime](https://gtfs.org/).
- Optional integrations include [Gemini](https://ai.google.dev/), [Mapbox](https://www.mapbox.com/), [Open-Meteo](https://open-meteo.com/), [OpenStreetMap](https://www.openstreetmap.org/copyright) and [DataMeet](https://datameet.org/). See [data attribution](docs/DATA_PROVENANCE.md) and [API setup](docs/API_SETUP.md).
- Camera ingestion, edge processing and event separation were informed by [OpenVisualCloud Smart-City-Sample](https://github.com/OpenVisualCloud/Smart-City-Sample) and the [smart-city topic](https://github.com/topics/smart-city). The project uses its own code and generated recording. [TACO](https://github.com/pedropro/TACO) informed the optional importer. [Training provenance and rights](ml/datasets/README.md).
