# Working on Nagar Nexus AI

Start with README.md and docs/DEMO_SCRIPT.md. DESIGN.md records the visual direction. Keep the citizen, officer and worker flows usable on narrow screens.

- The Next.js app lives in apps/web. Start with app/page.tsx for navigation and app/report.tsx for intake.
- FastAPI owns permissions and state transitions in services/api/main.py. Model input and validation live in services/api/vision.py. Keep provider secrets on the server.
- Use synthetic cases for tests. Keep demo and hosted accounts separate. Label modeled closures and costs clearly.
- For schema changes, add the next numbered migration under supabase/migrations and update tests/postgres/migrations.mjs plus the workflow tests.
- Follow the checks in .github/workflows/check.yml. Run scripts/verify.py after building. Review generated screenshots before committing. Never commit environment files or real case evidence.

For a new feature, follow one case through the affected roles and include a regression test for denied access or a failed request. Update the walkthrough when controls change.
