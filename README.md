# Fog Mode

**Know your connection is at risk before you miss it.**

A winter rail connection planner for Indian passengers. Compare the time between trains with the time your group needs to walk between platforms. Try a delay, see what changed and switch the monitored route if a later train looks better.

![Fog Mode journey search](docs/home-1440.png)

## Run locally

Use Node 22.19+, npm, uv, Python 3.12 and Chrome. From the root in PowerShell run the API in one terminal.

~~~powershell
uv sync --frozen --link-mode=copy
.venv/Scripts/python -m uvicorn backend.fog.main:app --host 127.0.0.1 --port 8014
~~~

In another terminal start the web app.

~~~powershell
cd apps/web
npm ci
npm run dev -- --host 127.0.0.1
~~~

Visit [the web app](http://127.0.0.1:5173) and [interactive API schemas](http://127.0.0.1:8014/docs). SQLite creates fog.db locally. Use a guest session for the demo. To keep journeys across sessions, create a demo account **before** saving them. Guest data stays separate and access expires after 24 hours. Use only test credentials. Local sign-in uses salted scrypt and an opaque session token.

## Three-minute demonstration

- **0:00–0:25** Explain why a train arriving before the next departure can still leave too little walking time.
- **0:25–0:50** Start the demo from Home. New Delhi to Lucknow changes at Kanpur. The standard walk takes 14 of 40 minutes.
- **0:50–1:20** Open What if? Add 40 minutes to the inbound leg, then delay the second train too. Close the preview to show that the saved state is unchanged.
- **1:20–1:50** Apply Dense fog under Demo event. Inspect the critical warning, negative margin and notification. Switch monitoring to 10204. This never changes a reservation.
- **1:50–2:20** Apply Missing updates and then Feed lost. Show the widening range and the Unknown state. Reset to normal or start another demo for the original itinerary.
- **2:20–2:50** Show the simulated hourly weather, transfer settings and the engine tests. Only show cloud evidence after deployment. Auto demo advances through fog, stale reports, both delayed and recovery at roughly 30-second intervals locally.

![Journey monitor](docs/monitor.png)

## What powers the result

The React, TypeScript and Vite client uses React Router, TanStack Query, Motion, Tailwind and custom accessible controls. It polls authenticated state every five seconds while active. FastAPI validates inputs and scopes state to the current account. The same Python functions drive search, saved journeys, demo events and read-only previews.

- **Timetable** — Eight approximate station locations and 18 original illustrative services. Bounded chronological search considers overnight service days, up to four legs and waits under 12 hours. Ranking can favor duration, transfer count, margin or lower risk. Balanced adds penalties for risk, legs and poor visibility to arrival time. Only the first eight results are returned. Switches revalidate the proposed suffix and journey version.
- **Prediction** — UTC minutes internally, IST in the interface. trend-v1 carries the simulated delay forward, adds up to four minutes for a delay trend proxy and two minutes for visibility below 500 m at downstream stops. The illustrative spread increases with stops and stale observations. Estimates become unavailable after 60 simulated minutes. Station samples use hourly visibility and temperature fixtures. Mist is below 1500 m, dense fog below 500 m. These are demo assumptions.
- **Risk** — For each change subtract arrival and estimated walk from the updated onward departure. Same platform takes four minutes. Unknown platforms add seven to the station estimate. Passenger and manual allowances add time. With combined timing uncertainty U and margin B, clamp round(60 − 32 B/U) to 0–100. Thresholds are 20, 40 and 70. Cancellation or diversion blocks the train. Absent timing gives Unknown. Show the most vulnerable change. This score is heuristic. No labelled outcomes exist for MAE, coverage, precision, recall, lead time or false-alert rates.
- **Alerts** — Log severity transitions, changes to the feed or service, recovery and material delay changes (10 minutes with a 60-second delay-only cooldown). Compare versions to reject duplicates. Store 60 notices and up to 12 journeys per workspace. Use the bell to acknowledge them.

## Sources and limits

**All monitored journeys, platform numbers, disruption notices and weather are simulated.** Maps are coordinate-based schematics with individually selectable station markers. Confirm real travel through [NTES](https://enquiry.indianrail.gov.in/ntes/) and [IMD](https://mausam.imd.gov.in/). No ticket changes, fare checks, PNR handling or nationwide tracking.

An optional, separate Train tracker lookup uses the [irctc.dev public train-status endpoint](https://irctc.dev/live-train-status-api/). This is a third-party provider. A single response was verified for 12557, including 19 stops. Provider accuracy, coverage, redistribution rights and plan limits remain unverified. To use it locally put IRCTC_API_KEY in an ignored root .env, set IRCTC_ENABLED=1 and restart the API. Omit the key or set IRCTC_ENABLED=0 to disable it. The local adapter caches for two minutes, caps upstream requests at 20 per process per hour and accepts dates within three days of today. Never expose the local server publicly. The adapter is disabled in Lambda. No provider response is committed.

## Verification

~~~powershell
.venv/Scripts/ruff check backend
.venv/Scripts/python -m pytest -q
cd apps/web
npm run build
npm test
~~~

Playwright uses installed Chrome and isolated ports 5187 and 8197. In CI install Playwright Chromium. The browser tests regenerate [desktop](docs/home-1440.png), [mobile](docs/home-390.png) and journey screenshots. See [the handoff](thanay%20work.md) for results and remaining work.

## Credits

Original application and fixtures developed with OpenAI Codex. The winter train illustration was generated with OpenAI ImageGen. Fonts are Inter and Manrope via Fontsource (SIL OFL). Icons are from Lucide (ISC). See package-lock.json and uv.lock for dependencies. No external reference repository code or railway dataset was copied. The repository owner has not selected a project license.

## AWS and submission

The [AWS architecture and runbook](docs/aws.md) covers the SAM stack and verification steps. No deployed URL is available. Review the [submission draft](docs/submission.md) against the [competition rules](https://www.wemakedevs.org/aws/winter/rules) before recording.
