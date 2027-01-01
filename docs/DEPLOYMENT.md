# Deployment boundary

For local hybrid development, use the two app servers. See README for installation. Use host 127.0.0.1 on ports 3000 and 8000. The local demo contains known login credentials and persists trial databases. Keep it off the public internet.

For a hosted pilot, provision an isolated Supabase project, review and apply migrations in order, verify the private bucket and RLS, and configure the scoped runtime login with TLS. Disable demo mode, set explicit HTTPS origins and public API base, and build the frontend with public values only. Retest authentication, authorization, storage and signed URL expiry. Configure quotas, backups, retention and monitoring before real use. Docker validation is separate from the Vercel rollout.

## Vercel Hobby

Deploy from the repository root with [Vercel Services](https://vercel.com/docs/services). The Next.js web service owns the catch-all route. FastAPI handles /api/* with its existing /api/v1 prefix. The browser uses the same origin. The dynamic /ready handler calls /api/v1/ready via Vercel's NAGAR_API_URL binding. Leave that variable unset in the dashboard.

Use Python 3.12. Set APP_ENV=production, ALLOWED_ORIGINS to the public HTTPS origin, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and the scoped pooler DATABASE_URL. Add GEMINI_API_KEY and GEMINI_MODEL for AI. Store database and model credentials as sensitive variables. Only NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and the optional NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN go to the browser. Restrict the Mapbox public token to approved origins. Set the Supabase Auth site URL to the deployed HTTPS origin before enabling email confirmations. Never upload the admin key.

Use vercel dev --local to test both services. Check /, /ready and /api/v1/health after deployment. Verify requests to /api/v1/complaints without a session return 401. The public portal starts a temporary demo via /api/v1/guide. In hosted mode the session registry uses the database. Verify the judge_sessions migration and scoped grants, role switching, separation between sessions and expiry. Public demo roles must only operate on their own sample records. The current portal selector does not sign users into private accounts.

The optional scripts/check_hosted_photos.py test resets passwords for three explicit synthetic accounts, temporarily assigns staff roles and retains a resolved case. Use the local ignored .env with SUPABASE_SECRET_KEY and FIXTURE_CITIZEN, FIXTURE_OFFICER and FIXTURE_WORKER set to the approved test addresses. Keep this script off the deployment. Recheck roles if interrupted.

## Production Compose

Use compose.production.yml on a Docker host behind an HTTPS reverse proxy. The normal docker-compose.yml starts a local demo. Configure WEB_ORIGIN and API_ORIGIN as separate bare HTTPS origins. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and the scoped DATABASE_URL in the hosting secret store. Optionally add GEMINI_API_KEY, GEMINI_MODEL and NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN. No Supabase admin key is needed. Keep private credentials out of build arguments. Rotate previously shared credentials.

Run `docker compose -f compose.production.yml config --quiet`, then `docker compose -f compose.production.yml up -d --build`. Route the frontend to loopback 3000 and the API to loopback 8000. Do not record bearer headers, signed query strings or request bodies. Check /api/v1/health returns demo false and hosted true. Configure Supabase site URL, mail delivery and exact redirect origins. Verify a real sign-in, upload and role-restricted download before opening traffic. Roll back by redeploying the previous images without deleting database or storage data.

The YAML parser and native builds passed locally. Docker, public DNS, proxy, load tests and production monitoring remain unverified. Design studies in public/pricing.html and public/orvo are separate static previews. Exclude them from your public release if the civic deployment should be branded exclusively for Nagar.

## Kanpur release

Apply migration 004_field_positions.sql once after migration 003. Use /api/v1/ready for database and schema readiness. Host the API and frontend at separate HTTPS origins. Keep app secrets out of Next build arguments. Set resource quotas and a retention task for expired positions on an idle system. Run tests/postgres, pytest, the browser tests and scripts/verify.py. Production Docker contexts include the compressed graph and exclude the unrelated pricing and Orvo studies. A Docker engine and deployment host are still required to validate the container rollout.


## PS 04 rollout

Apply 006_operations.sql after 005. The new SQL tables, indexes, scoped grants and the updated private-evidence function must be available before rolling out FastAPI. An unscoped officer retains city access. An administrator with database owner rights can restrict a particular officer by inserting their profile ID and exact ward name in nagar.operator_wards. The application role has read-only access to that table. Check ward boundaries before onboarding staff. Verify anonymous requests to /api/v1/alerts and /api/v1/drones return 401. The public /api/v1/preview/transit endpoint always generates simulation data. For rollback restore the previous application release and leave additive data in place.

Keep credentials in the Vercel production environment. No operator importer, phone line, SMS gateway or persistent worker runs on Vercel by default. A scheduled integration host is required for unattended polling and retries. Review retention, backup, aggregate thresholds, alerts and the security register before a pilot.

## Public guided demo

Apply 007_judge_sessions.sql after 006. Keep APP_ENV=production on Vercel. The guide stores server-generated snapshots in nagar.judge_sessions, accessible through nexus_api. Each tab holds its random session handle in memory. End guide requests deletion. Abandoned sessions expire after 90 minutes and are purged on the next launch. Capacity is 100 active sessions and 3 MB compressed per session. Use sample photos only. Real accounts, provider webhooks, telemetry ingestion and delivery are separate.


## Camera release

Apply 008_sky.sql before the camera API. Its optional rollback at supabase/rollback/008_sky.sql removes camera records and should only be run after backing up evidence and reverting the API. Ship services/api/can_v1.npz with the Python function. The optional training and bridge environments stay off Vercel. The [submission video](FINAL_SUBMISSION.md) ships as apps/web/public/ps04-tour.mp4. Check the full file duration and a byte range after deployment. The loopback script scripts/tour.mjs produces a separate local preview in the ignored .vercel/walkthrough directory. It does not overwrite the submission video.
