# Deployment boundary

Local hybrid application only. See README for installation. Use host 127.0.0.1 on ports 3000 and 8000. The local demo contains known login credentials and persists trial databases. Keep it off the public internet.

For a hosted pilot, provision an isolated Supabase project, review and apply migrations in order, verify the private bucket and RLS, and configure the scoped runtime login with TLS. Disable demo mode, set explicit HTTPS origins and public API base, and build the frontend with public values only. Retest authentication, authorization, storage and signed URL expiry. Configure quotas, backups, retention and monitoring before real use. No public deployment or Docker validation has been performed.

## Production Compose

Use compose.production.yml on a Docker host behind an HTTPS reverse proxy. The normal docker-compose.yml starts a local demo. Configure WEB_ORIGIN and API_ORIGIN as separate bare HTTPS origins. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and the scoped DATABASE_URL in the hosting secret store. Optionally add GEMINI_API_KEY, GEMINI_MODEL and NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN. No Supabase admin key is needed. Keep private credentials out of build arguments. Rotate previously shared credentials.

Run `docker compose -f compose.production.yml config --quiet`, then `docker compose -f compose.production.yml up -d --build`. Route the frontend to loopback 3000 and the API to loopback 8000. Do not record bearer headers, signed query strings or request bodies. Check /api/v1/health returns demo false and hosted true. Configure Supabase site URL, mail delivery and exact redirect origins. Verify a real sign-in, upload and role-restricted download before opening traffic. Roll back by redeploying the previous images without deleting database or storage data.

The YAML parser and native builds passed locally. Docker, public DNS, proxy, load tests and production monitoring remain unverified. Design studies in public/pricing.html and public/orvo are separate static previews. Exclude them from your public release if the civic deployment should be branded exclusively for Nagar.

## Kanpur release

Apply migration 004_field_positions.sql once after migration 003. Use /api/v1/ready for database and schema readiness. Host the API and frontend at separate HTTPS origins. Keep app secrets out of Next build arguments. Set resource quotas and a retention task for expired positions on an idle system. Run tests/postgres, pytest, the browser tests and scripts/verify.py. Production Docker contexts include the compressed graph and exclude the unrelated pricing and Orvo studies. A Docker engine and deployment host are still required to validate the container rollout.
