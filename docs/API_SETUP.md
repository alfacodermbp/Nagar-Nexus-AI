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


## PS 04 free trial and optional adapters

No drone, carrier subscription or official timetable is required. Keep APP_ENV=demo on loopback and start both servers as documented in README. The dashboard simulator and synthetic buses use server logic. Optional device tools run outside the API bundle.

~~~powershell
.venv/Scripts/python -m pip install -r scripts/requirements-telemetry.txt
.venv/Scripts/python scripts/ps04.py simulate
.venv/Scripts/python scripts/ps04.py replay --device LOG01 --mission Survey --input survey.tlog
.venv/Scripts/python scripts/ps04.py mavlink --device RX01 --mission Survey --input udpin:127.0.0.1:14550 --system 1
.venv/Scripts/python scripts/ps04.py gtfs --date 20260112
~~~

- **Sky** — The browser simulation requires no keys. For the standalone sender, generate a unique high-entropy secret per device, at least 24 characters. In the ignored local server file set SKY_DEVICES to a JSON object keyed by device ID. Each value has key, mission and origin fields. Use SIM-01, Drain-04 and Simulated for the CLI simulator. LOG01 uses Replayed, RX01 uses Live with DRONE_TELEMETRY_MODE=live. Set SKY_DEVICE_KEY only on that sender. Replace the key on both ends to rotate it. Use only trusted local [MAVLink](https://mavlink.io/en/messages/common.html) sources. The bridge cannot prove the physical identity of an upstream UDP sender.
- **Transit** — Use the local [seven-file fixture](../datasets/transit-demo) for parsing. To replace the synthetic feed use a licensed [GTFS Schedule](https://gtfs.org/documentation/schedule/reference/) ZIP and optional [GTFS Realtime](https://gtfs.org/documentation/realtime/reference/) protobuf. Set GTFS_STATIC_URL and GTFS_REALTIME_URL on the importer, TRANSIT_DATA_MODE=authorized on the server and a unique TRANSIT_IMPORT_KEY on both. Use the current service date in YYYYMMDD. The operator schedules refreshes. Use --origin with your HTTPS deployment. A configured snapshot replaces the synthetic board.
- **Setu** — Start with the local call simulator. For a real test use a separate staging project, a voice-capable number from the provider and a consenting test caller. Carrier availability, Indian regulatory onboarding, billing and language support must be checked with the provider. Set IVR_WEBHOOK_BASE_URL to the bare HTTPS origin and IVR_PROVIDER to the chosen lowercase name. Keep IVR_LIVE=0 for provider tests. Use a dedicated staging database. No outbound calling is configured.
- **Exotel** — Request ExoML enablement and a test virtual number. Ask support to configure [authenticated HTTPS delivery](https://developer.exotel.com/docs/exoml/event-endpoint) using Basic username nagar and a separate EXOTEL_WEBHOOK_PASSWORD of at least 24 random characters. Confirm this header is sent for the initial POST and every [Gather action](https://developer.exotel.com/docs/exoml/verbs/gather). Set the inbound endpoint to /api/v1/ivr/exotel. The handler expects form fields CallSid and DigitsPressed and emits XML. Do not point a Passthru applet at this endpoint. Outbound account API credentials are reserved and unused. If your account cannot deliver authenticated callbacks, keep this adapter disabled.
- **Twilio** — Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN, then set the number's incoming voice webhook to HTTPS POST /api/v1/ivr/twilio. [Request authentication](https://www.twilio.com/docs/usage/security) uses the exact public URL and form fields. The [Gather](https://www.twilio.com/docs/voice/twiml/gather) callback supplies Digits. Test both languages and an incorrect PIN before enabling anything else. Optional IVR_RECORDING=consent also requires Gemini. After submission, explicit consent allows a [15-second recording](https://www.twilio.com/docs/voice/twiml/record) with a signed completion callback. The server requests deletion of the provider file, keeps a classified summary only when confident and logs failed deletion without the URL. Configure provider-side expiration and check deletion failures before enabling. Leave recording off unless lawful and approved.
- **Notifications** — In-app only by default. To enable the existing duty-desk adapter, configure a consenting test recipient and set ALERT_DELIVERY_MODE=consented-desk in addition to the existing SMS or WhatsApp settings. A case submission cannot supply a recipient. Browser notification permission is requested only on button press. No public alert is published automatically.


## Sky video sources

The public guided demo needs no device secret. Its recorded MP4 is generated. In Chrome over HTTPS, select Webcam or Local MP4. Grant camera permission only for an authorized source. For a USB webcam use Refresh inputs after permission and pick the intended device. Local MP4 is limited to 150 MB and 4K. Browser-supported H.264 is recommended. Video stays on the operator device, while JPEG samples go to the project API.

For an authorized drone, obtain the manufacturer's video endpoint and credentials separately from telemetry. Install the ML environment in [ml/README.md](../ml/README.md) and an OBS virtual camera driver. Configure SKY_APPROVED_RTSP privately on the operator machine. Never send this value to the web client. Use the manufacturer's approved network, a protected transport, and a single designated source. Run ml/.venv/Scripts/python ml/inference/bridge.py rtsp, then choose Drone · virtual camera, Refresh inputs and explicitly select that virtual device. No stream discovery runs. The bridge has a one-frame queue, three reconnect attempts, five-second network timeouts and Ctrl+C shutdown. Alternates are usb with SKY_USB_INDEX or file --file path.mp4. The monitor can only report the frames provided by the selected driver. Stop analysis if the bridge disconnects. Verify the physical source and clock with the operator.

Use the existing SKY_DEVICES registration and passive telemetry instructions. MAVLink carries telemetry separately. Only select a matching device and mission. Frame time is based on the browser clock. The system has no ground projection calibration. No flight commands are implemented.

## Civic follow-up

Apply `009_civic_followup.sql` and `010_support_privacy.sql` in order after 008. The latter restricts supporting photos to authorized staff. Use the existing scoped runtime connection and private bucket. Only the admin portal registers verified assets. Real pickup slots require the existing `Verified:` prefix. Sample assets and simulated rain stay in demo sessions.

Under `/api/v1`, authenticated clients use GET `/civic` and POST `/nearby`, `/community/{cid}`, `/assets`, `/pickup`, `/distinct/{cid}`, `/rescue`, `/rain/process`, `/rain/{id}/proof` and `/rain/{id}/review`. Access depends on role, ward and assignment.

Schedule `python scripts/process_rain.py` hourly in an environment with the production API dependencies, APP_ENV=production and server variables. No new provider key is needed. Check its exit code and retry failures. Unscoped officers can run the processor manually from Rain checks. The processor replays up to seven days of completed Open-Meteo hours at one Kanpur reference point. These are modeled estimates, not gauge measurements. Set RAIN_TRIGGER_MM before cleanup to change the 20 mm rolling 24-hour threshold. Monitor outages longer than seven days manually. No external scheduler is configured by the repository.

## Field devices

Register each verified Collection asset as an administrator. In hosted API settings only, set BIN_DEVICE_KEYS to a JSON object mapping each asset ID to its own random key of 32 or more characters. Send HTTPS POST requests to `/api/v1/bins/reading` with the X-Bin-Key header. The JSON body contains asset, integer fill (0–100) and at (Unix seconds). Keep clocks synchronized. Reports older than five minutes, more than 15 seconds ahead or out of order are rejected. No live receiver runs in demo mode.

A reading at 85% starts a case unless an active collection case exists. Sensor cases need a worker photo, an empty reading ≤25% after completion and officer approval within 15 minutes of that reading. ETA uses at least three unbroken rising readings spanning 15 minutes. The field UI supports manual refresh. Polling and transport from hardware require an operator bridge.

Open Drone Intelligence → Inspection fleet → Offline Bluetooth receiver once online and bookmark `/receiver/index.html` after the offline indicator appears. Use a browser with Web Bluetooth over HTTPS or loopback. The passive bridge must advertise Nordic UART Service 6e400001-b5a3-f393-e0a9-e50e24dcca9e and notify on 6e400003-b5a3-f393-e0a9-e50e24dcca9e. Each newline-delimited JSON packet needs increasing integer at, longitude x, latitude y, altitude in metres, speed in m/s and battery percent. Sample packet for a bench test

```json
{"at":1,"x":80.32,"y":26.48,"altitude":20,"speed":4,"battery":86}
```

The receiver keeps up to 1,000 points in memory and can export or replay a JSON array. Tracks contain precise positions. No flight controls, network upload or Bluetooth Mesh forwarding are included. Existing MAVLink ingestion remains separate.
