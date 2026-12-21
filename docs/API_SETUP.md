# Provider setup

No additional key is needed for the current local installation. Use isolated test data.

1. [Google AI Studio](https://ai.google.dev/gemini-api/docs/api-key) → select a project → Create API key. Check [model eligibility](https://ai.google.dev/gemini-api/docs/pricing) for free usage. Replace GEMINI_API_KEY in the root .env and revoke the shared key. Restart the API. Avoid real citizen photos on free services.
2. [Mapbox](https://docs.mapbox.com/help/getting-started/access-tokens/) → Tokens → create a public token. Limit origins to your local and deployed URLs. Save NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN in apps/web/.env.local. Check [usage limits](https://www.mapbox.com/pricing).
3. [Supabase](https://supabase.com/pricing) → Free project → Connect for project URL and session pooler. Copy the publishable key from API Keys. Match SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY with the corresponding NEXT_PUBLIC_ variables. DATABASE_URL belongs in the server file only. Keep the scoped database login. No admin secret is required.
4. [Open-Meteo](https://open-meteo.com/en/pricing) accepts noncommercial prototype requests without a key.

Rebuild Next after changing public variables. Run `python scripts/verify.py --live` and `python scripts/verify.py` in the activated project environment. Never send credentials in chat.
