# NAGAR NEXUS AI
**Predict. Protect. Transform.** · Hack Uttar Pradesh 2026 · PS 04

Kanpur sanitation teams can follow an issue from a citizen's photograph to an approved collection task and a verified cleanup. The same unresolved cases affect a road-network simulation. Officers can ask which routes and hospital connections might recover if drains were cleared before rain.

[Three-minute demo](docs/DEMO_SCRIPT.md) · [Implementation status](IMPLEMENTATION_STATUS.md) · [Security](SECURITY.md) · [Data](datasets/README.md)

![Kanpur interface](docs/kanpur.png)

## From a missed pickup to a dispatch decision

CityGraph links incidents to drains, roads and facilities. FutureLab compares no action, three greedy dispatch orders and two budget-constrained CP-SAT plans. The optimizer maximizes weighted service benefit subject to crew, shift, stop and cash limits. Optional per-ward service floors expose infeasible targets. In the [seeded benchmark](docs/BENCHMARKS.md), six jobs cost ₹2,532 versus ₹2,716 oldest-first. Risk is simulated.

```mermaid
flowchart LR
  UI[Next.js] --> API[FastAPI]
  API --> G[CityGraph and FutureLab]
  API --> D[Trial SQLite]
  API --> S[Supabase Auth, PostGIS and private evidence]
  API --> P[Gemini and Open-Meteo]
  UI --> M[Optional Mapbox]
```

[Architecture](docs/ARCHITECTURE.md) · [Model](docs/ALGORITHMS.md) · [Sources](docs/DATA_PROVENANCE.md) · [Free API setup](docs/API_SETUP.md) · [Deployment](docs/DEPLOYMENT.md) · [Before](docs/before/kanpur.png) · [Mobile](docs/mobile.png)

![Intervention comparison](docs/lab.png)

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
2. On Render use the services/api Dockerfile, production mode, the database connection and server configuration above. Restrict access to staging. Use /api/v1/health as the readiness endpoint. Configure HTTPS and the web origin.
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

Chrome tests launch isolated servers on 3021 and 8021, disable Gemini, save a separate ignored database and regenerate screenshots using staged UI captures as test photos. Keep the default API base for this run. Eight backend tests and one full browser scenario passed locally. One Chrome navigation took 242 ms on loopback. This single observation is not a Lighthouse score. See [status](IMPLEMENTATION_STATUS.md) for unverified paths and remaining work.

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

Open assigned jobs online as a worker before leaving coverage. Start work, attach a cleanup image and complete the case offline. Keep the same tab open until the pending counter clears. Reconnect to trigger ordered replay or use Sync updates. The server checks visibility and valid transitions. If a case changed, verify the server state before discarding local work. The encryption key lasts for the tab session. Closing the tab can lose unsynced work. The service worker caches a public reconnect page only.

Copilot answers questions about visible cases, ward counts, urgency and overdue work. Officers can set a budget and rainfall for a read-only dispatch comparison. Enable Gemini to classify the typed question. Case records stay on the server. Local rules handle missing credentials and provider failures. Follow-up questions inherit the ward until cleared.

[Sample team pricing](http://127.0.0.1:3000/pricing.html) and [Orvo design picker](http://127.0.0.1:3000/orvo/style-explorer.html) are separate design studies. Gather and its prices are illustrative. No subscriptions are charged.

## Orvo Studio · direction 02

Open [Orvo Studio](http://127.0.0.1:3000/orvo) with the local API and web server running. Select Try a demo to open Fern & Field (expand project details), Launch List (check off tasks) or Pocket Ledger (change expenses to recalculate the USD total). Reset demo restores the example.

Start a project accepts a name, type and brief. Gemini generates copy and sample entries within one of three templates. The local template option needs no AI. Edit project fields and switch preview widths. Save locally keeps one draft in this browser. Preview interactions are temporary. Export HTML downloads a self-contained website or app. Expert desk downloads a text brief for manual handoff.

The public draft route has per-process limits of five requests a minute and thirty an hour. Set a provider budget and shared quotas before exposing it at scale. No public hosting, accounts or live expert matching are included.
