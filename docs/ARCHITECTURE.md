# Architecture and development plan
1. Next.js UI → bearer-authenticated FastAPI → isolated SQLite demo or PostgreSQL with Supabase identity. Public map shows approximate cells only.
2. Validate citizen reports and append history alongside each authorized mutation. Officer dispatch precedes worker evidence and citizen signoff.
3. Model Kanpur with a synthetic weighted network. Compare scenarios and solve constrained tours separately from approvals.
4. Optional server-only Gemini advisory classification with local manual fallback.
5. Derive ward measures from cases, then check security boundaries and browser layouts.
6. Package, record measurements and document remaining production gates.

## Planning path

The public preview accepts scenario inputs and models two fixed synthetic incidents. The officer-only FutureLab handler reads active cases and available teams, builds CityGraph, evaluates six alternatives, and saves the inputs and result in simulation_runs with an audit event. The UI opens the existing case for individual approval. Replay consumes the role-filtered event history. Guided trials separate SQLite files and session tokens by trial ID. Hosted authentication cannot select a trial.


See [PS 04 data flow and APIs](PS04.md) for asynchronous notifications, location quality, passive inspection, transit import and phone callbacks. The service boundary remains web → api. The optional ingestion tools run on an operator machine.
