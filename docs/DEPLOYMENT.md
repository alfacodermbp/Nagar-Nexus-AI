# Deployment boundary

Local hybrid application only. See README for installation. Use host 127.0.0.1 on ports 3000 and 8000. The local demo contains known login credentials and persists trial databases. Keep it off the public internet.

For a hosted pilot, provision an isolated Supabase project, review and apply migrations in order, verify the private bucket and RLS, and configure the scoped runtime login with TLS. Disable demo mode, set explicit HTTPS origins and public API base, and build the frontend with public values only. Retest authentication, authorization, storage and signed URL expiry. Configure quotas, backups, retention and monitoring before real use. No public deployment or Docker validation has been performed.
