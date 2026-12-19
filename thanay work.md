# Thanay work

Branch **thanay** started at 7e9e980. The [master prompt](master%20prompt.md) is a byte-for-byte copy of the supplied brief. Use [README](README.md) for setup, demo and assumptions.

## Implemented locally

- [x] Sections 3–7 and 26–27. React and TypeScript app with all requested routes, custom wordmark, rail panorama, dark and light themes, mobile navigation, motion and reduced-motion handling.
- [x] Sections 8–10 and 19. Station and service selection, booked legs, dated multi-leg routing, five sorts, estimated transfers, saved journeys, alternatives and switching. Only illustrative schedules.
- [x] Sections 11–16 and 21. Simulated train timelines, delay baseline, ranges, personalized risk, missing updates, per-transfer explanations and non-persistent what-if previews. A separate local live train lookup succeeded for 12557. The API key stays in an ignored root .env.
- [x] Sections 17–18. Sampled weather chart and schematic map, date, severity, category and station filters for simulated notices with journey matching.
- [x] Sections 20, 25, 28–29 and 35. FastAPI, Pydantic, guest and local account sessions, isolated SQLite persistence, preferences, version checks, background demo sequence, automatic refresh and in-app alert history.
- [x] Sections 31–32. Production build, 26 pytest cases and three Playwright tests passed. Chrome exercised 11 routes at 360, 390, 768, 1024, 1440 and 1920 pixels. Inspected screenshots of home, monitor and weather. Real-device accessibility and performance testing remains.

- [x] Sections 24–25, 33–34 and 36. Added [SAM template](infrastructure/template.yaml), [deployment runbook and diagram](docs/aws.md) and [submission draft](docs/submission.md). cfn-lint passed. Mocked bus dispatch, archive, recipient limits and event deduplication passed. See backend/fog for Lambda entry points and storage adapters. Working locally with Python 3.12 and Node 22.

## Second pass on thanay

- [x] Sections 3–7. Updated the palette, typography, rail search, navigation controls, transfer indicators, buttons and day theme. Added original train, weather and warning illustrations. [Desktop](docs/rail-search.png) and [mobile](docs/rail-mobile.png) previews show Home with the local key enabled.
- [x] Section 5. Implemented all six requested interactions in apps/web/src/interactions.tsx and express.css. Tab pills stretch toward the selected option, skeletons reveal content with a shimmer, pending buttons become progress bars, header search expands, the theme wipe starts at the toggle and successful actions draw a check. Reduced motion and a fallback for browsers without view transitions are included.
- [x] Sections 8, 11, 19 and 22. Local on-demand station, train name, direct timetable, schedule, running report, fare and class availability lookups. Includes an interactive coordinate schematic, boarding date offsets and separate running and timetable views. Use apps/web/src/rail.tsx and backend/fog/provider.py. No PNR collection or bulk imports.
- [x] Sections 13–15 and 21. One-time two-train transfer check with station and weekday validation, personal walking preferences and separate scheduled and live margins. The live score needs matching recent reports. Missing, stale, ambiguous or inconsistent observations give Unknown. Tested this comparison with synthetic inputs. A real two-train outcome has not been verified.
- [x] Sections 29–32. Local server-side key, validated response fields, temporary cache, per-process caps and authenticated lookups. Live checks returned nine scheduled New Delhi to Lucknow services and a ten-stop schedule, running report, fare breakdown and future seat calendar for 12230. Automated tests use synthetic payloads. The production build and Ruff passed. Playwright checked motion states with animations enabled, plus the existing reduced-motion checks.

## Local development

- [x] Added `start-dev.cmd` to launch FastAPI and Vite together on Windows. The launcher installs missing dependencies, checks readiness through the Vite proxy and stops the servers it starts.

## Station search fix

- [x] Sections 7–8, 22 and 31. Station autocomplete keeps valid provider results when individual rows are malformed. The UI requires a returned station, supports retry and accepts exact name or code matches with Enter.
- [x] Live checks returned Surat (ST) for `sur`, `sura`, `surat` and `ST`. A Surat-to-Lucknow search returned one scheduled service for the tested date. The backend suite has 27 passing tests, and a Chrome regression test covers retry and selecting the verified station code.

## Map and fog outlook

- [x] Sections 17–18 and 36. Train schedule page now shows an OpenFreeMap and MapLibre map with stop markers coloured by forecast fog band and a dashed route labelled approximate ([fogmap.tsx](apps/web/src/fogmap.tsx)). New `GET /api/rail/{number}/fog` uses Open-Meteo hourly visibility at each stop's scheduled time. Bands follow IMD: very dense <50 m, dense <200 m, moderate <500 m, shallow <1 km. Stops whose coordinates contradict timetable distance are dropped (provider listed Rampur in West Bengal). Dashboard links to IMD district warnings; no IMD API is called. irctc.dev 402 (out of credits) returns a clear 503 message.
- [x] Verified in Chrome on 2026-12-18: tiles loaded from OpenFreeMap, 9 markers for 12230, dashed route and attribution visible ([screenshot](docs/fogmap.png)). Fixed MapLibre worker failing to load under Vite. Live `/fog` call for 12230 returned visibility for all stops (all clear that day). A foggy forecast has not been observed yet. [ATTRIBUTIONS.md](ATTRIBUTIONS.md) added. Ruff, 30 pytest cases, Prettier, production build and 4 Playwright tests passed. No Playwright test covers the map because tests run with provider lookups disabled.

## Live weather, scenarios, replay, events, Cognito and tests (2026-12-18)

- [x] Sections 17–18. Command center stops and the Weather radar now use the Open-Meteo hourly forecast for the eight demo stations ([live_weather.py](backend/fog/live_weather.py)). Each stop takes the forecast at its estimated arrival, so delays move trains into later weather, and visibility under 500 m still adds to the delay trend. One request covers all stations, cached 30 minutes. On failure or outside the forecast window the sample model fills in and the UI says "sample". Verified live: CNB returned 5.5 km at 07:00 on 2026-12-18 (clear morning, so no fog observed yet).
- [x] Section 12. Scripted platform-change and cancelled-connection scenarios ([replay.py](backend/fog/replay.py)). A platform change now moves the connection to platform 10 and adds 6 min to the walk; the command center explains it. The cancellation script ends Critical with a backup train in the alert.
- [x] Section 23. Replay mode. Choose a scenario or replay in the command center and press Play. Each step is a TrainStatusUpdated event through the same dispatch, worker and risk path. Tapes: three simulations, a reconstructed winter fog replay and a replay of the journey's own recorded updates. Alerts carry Simulation or Replay, and the banner reads "Simulation and replay". There is still no licensed historical feed, so the winter tape is reconstructed, not recorded.
- [x] Section 24. ConnectionRiskChanged, WeatherForecastUpdated and NotificationRequested events. SNS email moved to the NotificationRequested handler and is sent at most once per alert. The scheduled tick publishes WeatherForecastUpdated when a station's worst IMD fog band changes. A new TrainDay DynamoDB index (train, date → owner, journey) finds affected journeys; locally a SQLite watches table does the same.
- [x] Section 29. Deployed mode uses Cognito: the browser calls Cognito InitiateAuth directly (no password reaches the API), refreshes once on 401, and the API validates access tokens with GetUser (cached 5 min). Registration still goes through the API because the pool disallows self sign-up. Local accounts are unchanged for development. "Start judge demo" on the sign-in page opens an isolated 24-hour workspace with a monitored two-train journey, no password.
- [x] Section 31. Vitest and React Testing Library (`npm run test:unit`, 9 tests: command center access, replay player, platform-change copy, weather source labels, Cognito sign-in and refresh). Backend has 41 pytest cases, including an intruder hitting events, simulate, switch, replay, delete and notifications on another user's journey (all 404 or no effect). Playwright 5 tests pass, including the judge demo playing the cancelled-connection script. Ruff, Prettier, production build, cfn-lint, `sam validate --lint` and `sam build` pass. Nothing was deployed.

## Live planner and weather follow-up (2026-12-19)

- [x] Sections 3–8. The local live app has responsive desktop and phone layouts, a glass navigation bar with an animated selection indicator, and dates displayed as DD/MM/YYYY. Station fields keep a single focus outline and open suggestions only after two characters.
- [x] Sections 8–10 and 13–18. The planner takes only From, To and Date. It checks dated direct services and up to two same-station changes at selected interchanges. It requires 15 minutes beyond the estimated platform walk and ranks routes using arrival time, journey duration, transfer margin and forecast conditions. Each change shows the station, time between trains, estimated walking time, time left after walking and the lowest hourly visibility forecast during the transfer. Severe weather and missing forecast hours are flagged. [Planner UI](apps/web/src/journey-ui.tsx) · [Routing](backend/fog/provider.py)
- [x] Verified Surat → Silchar for 22/12/2026 using live timetable lookup. Train 22664 leaves Surat at 11:45 and reaches Vijayawada Junction on 23/12 at 08:45. Train 15607 leaves Vijayawada at 16:00 and reaches Silchar on 25/12 at 16:45. All times are IST. The scheduled change allows 7 h 15 min, with 6 h 50 min left after a 25-minute estimated walk. Open-Meteo returned a minimum forecast visibility of 10.6 km during the change.
- [x] Section 17. The Weather page now has an interactive OpenFreeMap basemap with visibility markers for the selected hour. Clicking a marker selects that station in the forecast panel. Verified real map tiles, station selection, and the phone layout in Edge. [Map](apps/web/src/fogmap.tsx)
- [x] Section 31. The production build, 45 backend tests and 9 frontend unit tests passed. Routing tests cover a change after midnight, a route with two changes, and partial forecasts. Verified the Surat → Silchar result in a phone-sized Edge viewport. Changes were verified locally.

## Remaining

- [ ] Sections 2, 24–25 and 33–34. Deploy and verify the AWS stack and Amplify frontend after AWS account verification. No deployment, Cognito sign-in, TrainDay query or SNS receipt verified in AWS. Enable RunSchedule so replays and weather events advance in the cloud (one step per minute there).
- [ ] Sections 11–12, 17–18 and 22–23. Keep irctc.dev lookups local. Confirm provider permission before public deployment or retention. Obtain appropriately licensed sources for background monitoring, full live routing, historical data and replay. Implement live journey updates and validate real transfer outcomes. Integrate licensed weather forecasts, official notices, event-aware rerouting and validated station transfer data. No trained model or real-world metrics.
- [ ] Sections 5, 10, 16–21. Motion between timed observations, route overlays, richer risk history, accessible chart alternatives and adaptive alerts with durable delivery retries. Expand service coverage and transfer rules between station complexes.
- [ ] Sections 29–32. Security review, rate limits across instances, session hardening, expired local session cleanup, concurrency/load and production browser QA. Review two dependency deprecation warnings for Starlette TestClient and Mangum.
- [ ] Sections 36–39. Confirm attribution and licensing, record a sub-three-minute demonstration with real AWS evidence, finish competition submission and check each acceptance box against actual results. No submission made.
