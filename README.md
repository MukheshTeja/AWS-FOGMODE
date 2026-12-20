<p align="center">
  <img src="apps/web/public/app-192.png" width="84" height="84" alt="Rail Relay train logo">
</p>

<h1 align="center">Rail Relay</h1>

<p align="center"><strong>Railway journey planning and connection checks for India</strong></p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-23594c?style=flat-square&amp;logo=react&amp;logoColor=f0f3e4">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-23594c?style=flat-square&amp;logo=typescript&amp;logoColor=f0f3e4">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-23594c?style=flat-square&amp;logo=vite&amp;logoColor=f0f3e4">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-23594c?style=flat-square&amp;logo=tailwindcss&amp;logoColor=f0f3e4">
  <img alt="Python" src="https://img.shields.io/badge/Python-23594c?style=flat-square&amp;logo=python&amp;logoColor=f0f3e4">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-23594c?style=flat-square&amp;logo=fastapi&amp;logoColor=f0f3e4">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-23594c?style=flat-square&amp;logo=sqlite&amp;logoColor=f0f3e4">
</p>

<p align="center">
  <a href="#run-locally">Run locally</a> ·
  <a href="#how-routing-works">Routing</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#api-reference">API</a> ·
  <a href="#aws-deployment">Deploy on AWS</a> ·
  <a href="#verification">Tests</a>
</p>

Rail Relay is an installable web app that finds journeys with up to four trains. It calculates how much time is left after walking between platforms and shows forecast visibility at each change. If you already have two tickets, you can check the connection and, with a local railway provider, watch it for changes.

## What you can do

| Feature | What Rail Relay shows |
| --- | --- |
| Plan a journey | Compare scheduled direct trains and connecting itineraries. See every leg, boarding and arrival station, and transfer. |
| Compare options | Travel duration, number of changes, time left after walking, and visibility at each transfer. A Recommended label identifies one suitable itinerary when the evidence supports it. |
| Track a train | Scheduled stops, running reports, delays, service changes, route visibility, fares, and seat availability. Coverage depends on the railway provider. |
| Check a booked connection | Scheduled and live margins for two trains at a shared station. A live margin requires a recent, consistent report for both trains. |
| Watch a connection | Save and recheck a booked connection on a local instance with the provider enabled. Alerts cover risk changes, material changes to the margin, and stopped live updates. |
| Try a what-if | Try changes to delays, platforms, walking pace, fog, or report freshness. No railway lookup or account is required. |
| Install the web app | Add the HTTPS deployment to a compatible phone’s home screen. It opens in a standalone window. Journey checks require an internet connection. |

Rail Relay helps with planning. It does not book tickets or confirm a reservation. Verify travel with [Indian Railways NTES](https://enquiry.indianrail.gov.in/ntes/) and check official weather warnings with the [India Meteorological Department](https://mausam.imd.gov.in/).

## Run locally

Use Node.js 22.19 or later with npm, Python 3.12 or 3.13, and [uv](https://docs.astral.sh/uv/). Copy [`.env.example`](.env.example) to `.env` if you want to change the defaults.

On Windows, run [`start-dev.cmd`](start-dev.cmd) from the repository root to start both servers. The launcher installs missing dependencies. For a manual start, run the API from the repository root.

```powershell
uv sync --frozen --link-mode=copy
uv run --frozen -m uvicorn backend.rail_relay.main:app --host 127.0.0.1 --port 8014
```

In a second terminal, install the frontend dependencies and start Vite.

```powershell
cd apps/web
npm ci
npm run dev -- --host 127.0.0.1
```

Open the [web app](http://127.0.0.1:5173), the [API health endpoint](http://127.0.0.1:8014/api/health), or the [interactive API reference](http://127.0.0.1:8014/docs).

### Choose a data mode

- **Demo.** Set `RAIL_RELAY_DEMO=1` in the root `.env`, then restart the API. Choose **Start demo** on Home or **Start judge demo** from sign-in. The demo uses an illustrative timetable and labels scripted updates as simulation or replay.
- **Local railway lookup.** Set `IRCTC_ENABLED=1` and `IRCTC_API_KEY` in the ignored root `.env`. Use a key from an authorized subscription and review the [provider terms](https://irctc.dev/terms/). The server keeps the key out of the frontend bundle. On AWS, the Lambdas read the key from the SSM SecureString `/rail-relay/irctc-api-key` instead.
- **Weather.** The server uses Open-Meteo by default. Use `WEATHER_LIVE=0` for deterministic demo weather. Set `OPEN_METEO_API_KEY` to use the commercial endpoint when your plan requires it. [Open-Meteo forecast API](https://open-meteo.com/en/docs)

| Setting | Purpose |
| --- | --- |
| `RAIL_RELAY_DEMO` | Enables the demo timetable, simulated trains, scripted scenarios, and replay. Defaults to `0` in the example environment. |
| `RAIL_RELAY_DB` | Overrides the local SQLite file. A fresh install creates `rail-relay.db`. An existing `fog.db` can still be opened when the new file is absent. |
| `IRCTC_ENABLED`, `IRCTC_API_KEY` | Controls the local railway integration. The example environment keeps it disabled. |
| `WEATHER_LIVE`, `OPEN_METEO_API_KEY` | Controls live forecasts and optionally selects a licensed forecast endpoint. |
| `REPLAY_GAP` | Seconds between automatic demo steps. The default is 30. |
| `TEST_API` | Vite’s local API proxy target. The default is `http://127.0.0.1:8014`. |
| `VITE_API_URL` | Public backend base URL baked into a frontend build. Leave it empty when using the local Vite proxy. |

### Try the demo

1. Start the New Delhi to Lucknow demo, which changes trains at Kanpur Central.
2. Open **What if?** and add 40 minutes to the first train. Try delaying the second train too and compare the new margins.
3. Apply **Dense fog** to the monitored journey and inspect the warning and notification. Switch monitoring to an alternative if you want to follow that train.
4. Apply **Missing updates** and then **Feed lost** to see how stale data affects the estimate. Open **Scenarios and replay** for a scripted example of a cancellation or recovery.

## How routing works

1. **Find candidate routes.** The live planner checks direct trains on the requested date. It uses station boards and known regional junctions to find feeder services. It checks outward from the origin and back from the destination to identify routes with up to four trains.
2. **Validate each schedule.** The planner checks each leg against a dated timetable, including overnight changes and service days. Each transfer must allow the estimated platform walk plus 15 minutes, with a wait of no more than 12 hours. A route only appears if its validated legs reach the destination.
3. **Compare transfers.** Results show the wait, estimated walk, remaining margin, and lowest available hourly visibility. They also flag forecasts of severe weather and missing forecast hours.
4. **Recommend one itinerary.** Rail Relay adds a one-hour penalty per transfer to scheduled journey duration when comparing eligible routes. This favors fewer changes when travel times are close. To qualify, a connecting itinerary needs at least 30 minutes after walking at every transfer. Each forecast must be complete, show at least 1 km visibility, and show no severe weather during the transfer. Direct trains have no transfer forecast requirement.
5. **Explain the limits.** A search can attempt 20 station-board or timetable lookups and up to four more schedules for transfer coordinates. The provider can limit coverage further. **Timetable checked** refers to scheduled service and feasible transfers. It does not indicate live operation, available seats, or a booking.

The connection margin is onward departure minus inbound arrival minus walking time. The live checker distinguishes scheduled and live margins and excludes reports older than an hour or inconsistent with the timetable. Delay spreads and connection probabilities are heuristic estimates. Rail Relay uses a seeded simulation to estimate the chance of a transfer and a range of possible margins. It has no measured accuracy against real passenger outcomes.

## Architecture

The React and TypeScript frontend talks to FastAPI. Local development and the AWS template share the request handlers, simulation engine, and data models.

```mermaid
flowchart LR
    subgraph Local["Local development"]
        direction TB
        LocalWeb["React web app"] --> Proxy["Vite proxy"] --> LocalAPI["FastAPI"]
        LocalAPI --> SQLite[("SQLite")]
        LocalAPI --> Providers["irctc.dev and Open-Meteo"]
    end

    subgraph AWS["AWS demo deployment"]
        direction TB
        Web["Browser or installed web app"] --> Amplify["Amplify Hosting"]
        Web --> Cognito["Amazon Cognito"]
        Web --> Gateway["API Gateway"] --> API["FastAPI Lambda"]
        API --> DynamoDB[("DynamoDB")]
        API --> Bus["EventBridge bus"] --> Worker["Worker Lambda"]
        Scheduler["EventBridge Scheduler"] --> Worker
        Worker --> DynamoDB
        Worker --> Archive["Private S3 archive"]
        Worker -.-> SNS["Optional SNS email"]
    end

    classDef client fill:#dceac6,color:#1d3a30,stroke:#5b7a64
    class LocalWeb,Web client
```

| Layer | Responsibility |
| --- | --- |
| Web client | React Router handles navigation, TanStack Query loads server state, and MapLibre renders route and weather maps. The active app polls account state every five seconds. |
| FastAPI | Validates input, separates workspaces by account or guest session, assembles routes, and calculates connection risk. |
| Provider integration | The local railway adapter checks responses against the requested train and station pair. It uses an in-memory cache and a process-wide limit of 24 railway requests per minute and 150 per hour. Saved watches retain their latest checked result and margin history. |
| Storage | SQLite stores local workspaces. The AWS template uses DynamoDB for workspaces, expiring records, and indexes for due work and affected train runs. Revision checks protect concurrent writes. |
| Worker | Locally, FastAPI runs the scheduler. In AWS, EventBridge sends scripted train updates and weather changes to the worker. The optional one-minute schedule advances due demo work. |
| Notifications | The app stores notices in the workspace and can show browser notifications while open. The AWS demo can email one consenting recipient. CloudWatch logs and an SQS failure queue support troubleshooting. |

A saved live connection becomes due for a recheck every 15 minutes while the local API is running. The AWS template supports scripted monitoring. Live background monitoring in AWS needs a railway source that permits hosted use.

### Repository map

| Path | Contents |
| --- | --- |
| [`apps/web/src/`](apps/web/src/) | Pages, journey and connection UI, client data access, and frontend tests |
| [`apps/web/public/`](apps/web/public/) | Manifest, service worker, app icons, runtime artwork, and notices |
| [`backend/rail_relay/`](backend/rail_relay/) | API handlers, railway and weather adapters, risk models, replay, and storage |
| [`backend/tests/`](backend/tests/) | API, routing, risk, weather, isolation, and event tests |
| [`infrastructure/template.yaml`](infrastructure/template.yaml) | AWS Serverless Application Model (SAM) template |
| [`docs/aws.md`](docs/aws.md) | AWS deployment, verification, and cleanup runbook |

## API reference

See the [OpenAPI specification](http://127.0.0.1:8014/openapi.json) and [interactive reference](http://127.0.0.1:8014/docs) when the local API is running. Requests use JSON, station codes such as `NDLS` and `CNB`, and dates in `YYYY-MM-DD` format. The UI displays Indian Standard Time (IST). Route payloads use Unix minutes for train times and Unix seconds for timestamps such as notification times.

Obtain a temporary guest token with `POST /api/auth/guest`. Send `Authorization: Bearer your_access_token_here` for protected endpoints. Local account login uses `POST /api/auth/login`. On AWS, the browser signs in to Cognito and sends its access token to the API.

| Area | Endpoints | Access |
| --- | --- | --- |
| Health and reference data | `GET /api/health`, `GET /api/network`, `GET /api/festivals?day=…` | Public |
| Sessions | `POST /api/auth/{mode}` with `guest`, `login`, `register`, or `demo`. `DELETE /api/session` ends a session. | Sign-in is public. `demo` requires demo mode. |
| Railway discovery | `GET /api/rail/stations?q=…`, `GET /api/rail/names?q=…`, `GET /api/rail/between` | Bearer and local provider |
| Journey planning | `POST /api/rail/journeys`, `POST /api/rail/connection` | Bearer and local provider |
| Train details | `GET /api/rail/{number}/schedule`, `/fares`, `/seats`, `/fog` under the same prefix. `GET /api/live/{number}?day=…` returns the running report. | Bearer and local provider |
| Watched connections | `GET /api/trips`, `POST /api/trips`, `POST /api/trips/{tid}/check`, `DELETE /api/trips/{tid}` | Bearer. Live checks require the local provider. |
| Workspace and weather | `GET /api/state`, `PATCH /api/preferences`, `POST /api/places`, `GET /api/weather/stations` | Bearer |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/{aid}`. Use `all` for `aid` to acknowledge all notices. | Bearer |
| Standalone simulator | `POST /api/what-if` | Public. No provider or persistent state needed. |
| Demo timetable and replays | `POST /api/search`, `GET /api/train/{number}?day=…`, `GET /api/replays` | Public in demo mode |
| Demo journey actions | `POST /api/journeys`, `POST /api/journeys/{jid}/events`, `/simulate`, `/switch`, and `/replay` under the same journey prefix | Bearer and demo mode |
| Demo journey details | `GET /api/journeys/{jid}/risk`, `GET /api/journeys/{jid}/alternatives`, `GET /api/weather/routes/{jid}`. `DELETE /api/journeys/{jid}` removes the journey. | Bearer. Demo mode is required for detail reads. |

### Call the connection simulator

Compare a planned transfer with a 30-minute inbound delay. The response includes both margins and estimated chances.

```powershell
$apiRoot = "http://127.0.0.1:8014"
$scenario = @{
    plan = @{ arrival = "10:00"; departure = "10:50"; platform = "Different" }
    change = @{ firstLate = 30 }
} | ConvertTo-Json
$opts = @{ Method = "Post"; ContentType = "application/json"; Body = $scenario }
Invoke-RestMethod "$apiRoot/api/what-if" @opts
```

### Search the live timetable

With the local provider enabled, create a guest session and search with an origin, destination, and travel date. The response includes `journeys`, `checkedInterchanges`, `limited`, and holiday rush notices. Each itinerary includes all `legs` and `transfers`. Its first transfer is also available as `transfer` for older clients.

```powershell
$session = Invoke-RestMethod "$apiRoot/api/auth/guest" -Method Post
$trip = @{
    origin = "NDLS"
    destination = "LKO"
    day = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
} | ConvertTo-Json
$opts = @{
    Method = "Post"
    ContentType = "application/json"
    Headers = @{ Authorization = "Bearer $($session.token)" }
    Body = $trip
}
Invoke-RestMethod "$apiRoot/api/rail/journeys" @opts
```

HTTP `401` indicates an expired or missing session. `404` means a resource is missing, belongs to another workspace, or requires demo mode. `409` signals a conflicting update, and `422` indicates invalid input. `429` indicates a rate limit. `502` and `503` can indicate unusable provider data, unavailable credits, or disabled integration. A planner response can still include checked routes when `limited` is true.

## AWS deployment

The SAM template defines manual Amplify hosting, a Cognito user pool, API Gateway, a FastAPI Lambda, DynamoDB, and a separate event worker. It leaves the demo and schedule disabled by default. Follow the [AWS runbook](docs/aws.md) for build commands, change-set review, frontend upload, smoke tests, and cleanup.

The [AWS-hosted Rail Relay app](https://rail-relay.d2bmbxb7oio3qq.amplifyapp.com/) runs in Sydney. Cognito hosts registration, email verification, sign-in and password recovery. Saved journeys, connection history, alerts and preferences are stored in each account's DynamoDB workspace. The public app uses the standard frontend, with previously saved simulations available in account history. Weather forecasts use Open-Meteo where available. Live railway lookup requires a provider permitted for hosted use.

## Verification

Run the backend checks from the repository root.

```powershell
uv run --frozen ruff check backend
uv run --frozen pytest -q
uv run --frozen cfn-lint -t infrastructure/template.yaml
```

Run the frontend checks from `apps/web`. Playwright uses installed Chrome locally and separate frontend and API ports. In CI, install Playwright Chromium before running the browser suite.

```powershell
cd apps/web
npm run build
npm run test:unit
npm test
```

The automated tests use illustrative timetable responses and local test databases. They cover overnight transfers, multi-train routing, provider limits, forecast gaps, connection risk, account isolation, and replay.

## Sources and credits

MapLibre renders OpenFreeMap and OpenStreetMap data. Open-Meteo supplies hourly forecasts, and irctc.dev supplies optional local railway data. See [attributions and third-party terms](ATTRIBUTIONS.md) for licences, notices, fonts, artwork, and data sources. Rail Relay was developed for AWS Winter Hacks with assistance from OpenAI Codex and Anthropic Claude Code. The [submission draft](docs/submission.md) contains the team’s demo pitch.
