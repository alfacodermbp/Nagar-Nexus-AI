import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 90000,
  workers: 1,
  use: {
    channel: process.env.CI ? undefined : "chrome",
    baseURL: "http://127.0.0.1:3021",
  },
  webServer: [
    {
      command: "npm run start -- -H 127.0.0.1 -p 3021",
      url: "http://127.0.0.1:3021",
    },
    {
      command:
        "python -m uvicorn main:app --app-dir ../../services/api --port 8021",
      env: {
        ALLOWED_ORIGINS: "http://127.0.0.1:3021",
        APP_ENV: "demo",
        NAGAR_E2E: "1",
        GEMINI_API_KEY: "",
        NAGAR_DB: "e2e-" + Date.now() + ".db",
      },
      url: "http://127.0.0.1:8021/api/v1/health",
    },
  ],
});
