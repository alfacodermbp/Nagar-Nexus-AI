# Provider setup

No additional key is needed for the current local installation. Use isolated test data.

1. [Google AI Studio](https://ai.google.dev/gemini-api/docs/api-key) → select a project → Create API key. Check [model eligibility](https://ai.google.dev/gemini-api/docs/pricing) for free usage. Replace GEMINI_API_KEY in the root .env and revoke the shared key. Restart the API. Avoid real citizen photos on free services.
2. [Mapbox](https://docs.mapbox.com/help/getting-started/access-tokens/) → Tokens → create a public token. Limit origins to your local and deployed URLs. Save NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN in apps/web/.env.local. Check [usage limits](https://www.mapbox.com/pricing).
3. [Supabase](https://supabase.com/pricing) → Free project → Connect for project URL and session pooler. Copy the publishable key from API Keys. Match SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY with the corresponding NEXT_PUBLIC_ variables. DATABASE_URL belongs in the server file only. Keep the scoped database login. No admin secret is required.
4. [Open-Meteo](https://open-meteo.com/en/pricing) accepts noncommercial prototype requests without a key.

Rebuild Next after changing public variables. Run `python scripts/verify.py --live` and `python scripts/verify.py` in the activated project environment. Never send credentials in chat.

## Newly connected services

No additional keys are required for the OSM extract, DataMeet polygons, browser location, weather or river outlook. Allow location in the browser over HTTPS or localhost. Review the [Open-Meteo usage terms](https://open-meteo.com/en/pricing) before commercial deployment.

Manual SMS and WhatsApp links open a draft for review. [UP Jansunwai](https://www.jansunwai.up.nic.in/onlineComplaint) and [KMC contacts](https://kmc.up.nic.in/key-contacts.html) are official handoffs. Filing and tracking in the government system still require that system.

Optional automatic duty-desk messages use the [Twilio trial](https://www.twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account). Verify your test phone, obtain Account SID and Auth Token in the console and choose an SMS-capable sender or [join the WhatsApp sandbox](https://www.twilio.com/docs/whatsapp/sandbox). Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM and NAGAR_DUTY_PHONE in server secrets. Use international numbers with a leading plus and no channel prefix. Set NAGAR_ALERT_CHANNEL to sms or whatsapp only for an opted-in destination. Configure TWILIO_CONTENT_SID for an approved WhatsApp template with variables 1 for case ID and 2 for status. Trial and regional delivery restrictions apply. Live use can cost money.

Only hosted production sends assignment, completion, resolution and escalation notifications. The cap is 20 attempts per hour per API process. The audit records provider acceptance or failure. No guaranteed delivery or retries. The feature defaults to off. Do not share secrets in chat.
