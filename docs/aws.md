# AWS deployment runbook

**Status** — The template passed cfn-lint locally. No AWS resources were deployed. The host had no AWS CLI, SAM CLI or configured profile. The EventBridge and SNS calls were tested using in-process doubles. There is no verified public URL or delivered email.

## Design

```mermaid
flowchart LR
  Web[Amplify SPA] --> HTTP[HTTP API]
  HTTP --> API[FastAPI Lambda]
  API --> Cognito
  API <--> DDB[(DynamoDB)]
  Scheduler[EventBridge Scheduler] --> Worker[Worker Lambda]
  Worker -->|query due index| DDB
  Worker -->|scheduled demo step| Bus[EventBridge]
  API -->|manual demo step| Bus
  Bus -->|TrainStatusUpdated| Worker
  Worker --> S3[Private simulation archive]
  Worker --> ETA[Estimate delay and range]
  ETA --> Risk[Walk time and buffer]
  Risk --> Search[Find feasible suffixes]
  Search --> Policy[Decide alert]
  Policy -->|conditional write| DDB
  Policy -->|ConnectionRiskChanged, NotificationRequested| Bus
  Bus -->|NotificationRequested| Worker
  Worker -->|single demo owner, once per alert| SNS
  Scheduler -->|forecast band change| Weather[Open-Meteo]
  Worker -->|WeatherForecastUpdated| Bus
  Worker -->|TrainDay index| DDB
  Worker -. failures .-> SQS
  API --> CloudWatch
  Worker --> CloudWatch
```

The browser signs in to Cognito directly and sends the access token; the API validates it with GetUser. Guests and the one-click judge demo use short local sessions. Scripted scenarios and replays send each step as a TrainStatusUpdated event, so they exercise the full pipeline; with RunSchedule enabled, steps advance once a minute. The worker handles both scheduled ticks and train events. Only ticks publish new events. A sparse Due index identifies up to 50 active workspaces per sweep. Manual updates are immediate locally, asynchronous through the bus on AWS. Each carries a journey version. DynamoDB stores serialized workspaces with conditional revisions, not an unbounded row per observation. The API recalculates detailed results on read. Seven-day log and queue retention and a 14-day lifecycle on parameter-only simulation archives bound storage. The model is entirely deterministic. See [SAM ScheduleV2](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-schedulev2.html).

## Preflight and deploy

1. Install AWS CLI v2, SAM CLI and Docker. Sign into an authorized profile. Check identity locally, region support, IAM permissions and available credits. Review [pricing](https://calculator.aws/) before creating anything. Budget for API requests, Lambda duration, on-demand DynamoDB, logs, dashboard, alarm, storage, events, Cognito, email and Amplify transfer. A foreground client polls approximately 720 times per hour. The optional minute schedule runs up to 1,440 times per day. It is disabled by default. No budget alerts are configured.
2. Run from repository root with Docker running. Use a dedicated stack and account. Inspect the packaged artifacts for secrets. Package only the backend directory. Keep credentials and databases outside it.

```powershell
aws sts get-caller-identity --query 'length(Account)'
sam validate --lint -t infrastructure/template.yaml
sam build --use-container -t infrastructure/template.yaml
sam deploy --guided --confirm-changeset --stack-name fog-mode-demo
```

Review generated roles, retained resources and the change set before approving. Select RunSchedule ENABLED for automatic simulation. Leave DemoOwner empty initially. No passenger data or provider credentials are required. Record the ApiBase, AppId and WebOrigin outputs. Confirm the API health URL by appending /api/health to ApiBase.

3. In apps/web set VITE_API_URL to ApiBase, without a trailing slash. Run npm ci and npm run build. Publish the **contents** of dist at the root of the main branch of the generated Amplify app via [manual deployment](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html). The template supplies the SPA rewrite and restricts API CORS to WebOrigin. No automatic Git builds. Test HTTPS and deep links.
4. Register a dedicated demo account. Verify guest isolation, account sign-in, journey creation and state in DynamoDB. Try manual fog, inspect the worker log version and S3 sample, compare alerts and switch trains. Check the scheduler's next tick, failed messages and CloudWatch. API operations live under /api. Local /docs lists payloads. A 401 indicates an expired token, 404 indicates an unavailable journey, 409 indicates conflicting state and 422 indicates invalid inputs.
5. For a consenting tester only, identify the registered workspace key in the table (user followed by a colon and the SHA-256 of the lowercase username). Set DemoOwner to that exact key through a reviewed stack update. On this dedicated topic create **one** SNS email subscription, confirm it in the recipient inbox and verify no other subscriptions exist. Trigger a new High or Critical event and confirm actual receipt. Never share a topic across users. Publishing follows the conditional write, so a failure after that write needs manual reconciliation. Add a transactional outbox before production use.
6. Disable the schedule when idle. To retire the demo, export needed records and inspect the resources and change set first. Use sam delete --stack-name fog-mode-demo only with authorization. The table, user pool and bucket are retained for separate review and can continue to incur charges. Remove the test subscription and review any remaining build artifacts.

The template is for a bounded hackathon demonstration. Add durable delivery retries, per-user throttling, an authentication review, verified feed ingestion, train instance indexes and broader operational alarms before a public rollout.
