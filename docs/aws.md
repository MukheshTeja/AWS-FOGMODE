# AWS deployment runbook

The template passes local `cfn-lint` validation. An AWS CLI profile can verify account access independently of deployment. EventBridge and SNS were tested with local doubles, and this repository has no verified public deployment URL or delivered cloud email.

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

The browser signs in to Cognito and sends an access token that the API validates with GetUser. Guests and the one-click judge demo use temporary application sessions. Scripted updates carry a journey version and use TrainStatusUpdated events. With RunSchedule enabled, the worker checks due demo work once a minute. A sparse Due index identifies up to 50 active workspaces per sweep.

Manual demo updates run immediately locally and asynchronously through EventBridge on AWS. DynamoDB stores serialized workspaces with conditional revisions. The API recalculates detailed results on read. Logs and failure messages expire after seven days. Parameter-only simulation archives expire after 14 days. [SAM ScheduleV2](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-schedulev2.html)

## Preflight and deploy

1. Install AWS CLI v2, SAM CLI and Docker. Sign into an authorized profile. Check identity locally, region support, IAM permissions and available credits. Review [pricing](https://calculator.aws/) before creating anything. Budget for API requests, Lambda duration, on-demand DynamoDB, logs, dashboard, alarm, storage, events, Cognito, email and Amplify transfer. A foreground client polls approximately 720 times per hour. The optional minute schedule runs up to 1,440 times per day. It is disabled by default. No budget alerts are configured.
2. Run from repository root with Docker running. Use a dedicated stack and account. Inspect the packaged artifacts for secrets. Package only the backend directory. Keep credentials and databases outside it.

```powershell
aws sts get-caller-identity --query 'length(Account)'
sam validate --lint -t infrastructure/template.yaml
sam build --use-container -t infrastructure/template.yaml
sam deploy --guided --confirm-changeset --stack-name rail-relay-demo
```

Review generated roles, retained resources and the change set before approving. For a demo deployment, set EnableDemo to 1 and RunSchedule to ENABLED. Both are off by default. Leave DemoOwner empty initially. Record the ApiBase, AppId and WebOrigin outputs. Confirm the API health URL by appending /api/health to ApiBase.

3. In apps/web set VITE_API_URL to ApiBase, without a trailing slash. Run npm ci and npm run build. Publish the **contents** of dist at the root of the main branch of the generated Amplify app via [manual deployment](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html). The template supplies the SPA rewrite and restricts API CORS to WebOrigin. No automatic Git builds. Test HTTPS and deep links.
4. Register a dedicated demo account. Verify guest isolation, account sign-in, journey creation and state in DynamoDB. Try manual fog, inspect the worker log version and S3 sample, compare alerts and switch trains. Check the scheduler's next tick, failed messages and CloudWatch. API operations live under /api. Local /docs lists payloads. A 401 indicates an expired token, 404 indicates an unavailable journey, 409 indicates conflicting state and 422 indicates invalid inputs.
5. For a consenting tester only, identify the registered workspace key in the table (user followed by a colon and the SHA-256 of the lowercase username). Set DemoOwner to that exact key through a reviewed stack update. On this dedicated topic create **one** SNS email subscription, confirm it in the recipient inbox and verify no other subscriptions exist. Trigger a new High or Critical event and confirm actual receipt. Never share a topic across users. Publishing follows the conditional write, so a failure after that write needs manual reconciliation. Add a transactional outbox before production use.
6. Disable the schedule when idle. To retire the demo, export needed records and inspect the resources and change set first. Use sam delete --stack-name rail-relay-demo only with authorization. The table, user pool and bucket are retained for separate review and can continue to incur charges. Remove the test subscription and review any remaining build artifacts.

The template is for a bounded hackathon demonstration. Add durable delivery retries, per-user throttling, an authentication review, verified feed ingestion, train instance indexes and broader operational alarms before a public rollout.
