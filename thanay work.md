# Thanay work

Branch **thanay** started at 7e9e980. The [master prompt](master%20prompt.md) is a byte-for-byte copy of the supplied brief. Use [README](README.md) for setup, demo and assumptions.

## Implemented locally

- [x] Sections 3–7 and 26–27. React and TypeScript app with all requested routes, custom wordmark, rail panorama, dark and light themes, mobile navigation, motion and reduced-motion handling.
- [x] Sections 8–10 and 19. Station and service selection, booked legs, dated multi-leg routing, five sorts, estimated transfers, saved journeys, alternatives and switching. Only illustrative schedules.
- [x] Sections 11–16 and 21. Simulated train timelines, delay baseline, ranges, personalized risk, missing updates, per-transfer explanations and non-persistent what-if previews. A separate local live train lookup succeeded for 12557. The API key stays in an ignored root .env.
- [x] Sections 17–18. Sampled weather chart and schematic map, date, severity, category and station filters for simulated notices with journey matching.
- [x] Sections 20, 25, 28–29 and 35. FastAPI, Pydantic, guest and local account sessions, isolated SQLite persistence, preferences, version checks, background demo sequence, automatic refresh and in-app alert history.
- [x] Sections 31–32. Production build, 16 pytest cases and two Playwright tests passed. Chrome exercised 11 routes at 360, 390, 768, 1024, 1440 and 1920 pixels. Inspected screenshots of home, monitor and weather. Real-device accessibility and performance testing remains.

- [x] Sections 24–25, 33–34 and 36. Added [SAM template](infrastructure/template.yaml), [deployment runbook and diagram](docs/aws.md) and [submission draft](docs/submission.md). cfn-lint passed. Mocked bus dispatch, archive, recipient limits and event deduplication passed. See backend/fog for Lambda entry points and storage adapters. Working locally with Python 3.12 and Node 22.

## Remaining

- [ ] Sections 2, 24–25 and 33–34. Deploy and verify the AWS stack and Amplify frontend after AWS access, permissions, budget and recipient confirmation. No deployment or SNS receipt verified.
- [ ] Sections 11–12, 17–18 and 22–23. Verify live timetable and feed rights, coverage and quotas. Implement normalized observation history, recorded replay and live journey updates. Integrate licensed weather forecasts, official notices, event-aware rerouting and validated station transfer data. No trained model or real-world metrics.
- [ ] Sections 5, 10, 16–21. Add tile-backed maps with permitted attribution, motion between timed observations, route overlays, richer risk history, accessible chart alternatives and adaptive alerts with durable delivery retries. Expand service coverage and transfer rules between station complexes.
- [ ] Sections 29–32. Security review, rate limits across instances, session hardening, expired local session cleanup, concurrency/load and production browser QA. Review two dependency deprecation warnings for Starlette TestClient and Mangum.
- [ ] Sections 36–39. Confirm attribution and licensing, record a sub-three-minute demonstration with real AWS evidence, finish competition submission and check each acceptance box against actual results. No submission made.
