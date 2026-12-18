import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: {
    baseURL: "http://127.0.0.1:5187",
    channel: process.env.CI ? undefined : "chrome",
    reducedMotion: "reduce",
  },
  timeout: 100000,
  webServer: [
    {
      command:
        (process.platform === "win32"
          ? "..\\..\\.venv\\Scripts\\python.exe"
          : "../../.venv/bin/python") +
        " -m uvicorn backend.fog.main:app --app-dir ../.. --port 8197",
      url: "http://127.0.0.1:8197/api/health",
      env: { FOG_DB: "testing.db", IRCTC_ENABLED: "0" },
      reuseExistingServer: false,
    },
    {
      env: { TEST_API: "http://127.0.0.1:8197" },
      command:
        "npm run dev -- --host 127.0.0.1 --port 5187 --strictPort --bypass-lock",
      url: "http://127.0.0.1:5187",
    },
  ],
});
