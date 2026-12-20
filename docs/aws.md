# AWS deployment runbook

The `rail-relay-demo` stack runs in `ap-southeast-2` (Sydney). Its [branded Amplify deployment](https://rail-relay.d2bmbxb7oio3qq.amplifyapp.com/) uses the standard GitHub `main` frontend throughout. The [original AWS address](https://main.d2bmbxb7oio3qq.amplifyapp.com/) also serves the app. Both addresses have separate guest sessions and use the same signed-in workspaces. The AWS stack sets `PublicDemo=0` to hide simulation controls from the public interface. Previously saved simulations remain in the signed-in user's journey history. Open-Meteo supplies forecasts when available. The railway provider remains disabled on AWS because its terms restrict redistribution. [Railway provider terms](https://irctc.dev/terms/)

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

The browser uses Cognito hosted sign-up, email confirmation, sign-in, and password recovery. It exchanges a one-time authorization code using PKCE and sends an access token to the API. The API checks the application and issuer and authenticates the token with Cognito `GetUser`. DynamoDB workspaces use the pool issuer and the account's stable Cognito subject so saved journeys, alerts, and preferences persist across sessions. Guests and the one-click judge demo have their own temporary workspaces. Scripted updates carry a journey version and use `TrainStatusUpdated` events. With `RunSchedule` enabled, the worker checks due demo work once a minute. A sparse `Due` index identifies up to 50 active workspaces per sweep. [Cognito authorization code flow with PKCE](https://docs.aws.amazon.com/cognito/latest/developerguide/using-pkce-in-authorization-code.html)

Manual demo updates run immediately locally and asynchronously through EventBridge on AWS. DynamoDB stores serialized workspaces with conditional revisions. The API recalculates detailed results on read. Logs and failure messages expire after seven days. Parameter-only simulation archives expire after 14 days. [SAM ScheduleV2](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-schedulev2.html)

## Deployment verification

- Signed in through Cognito from the Amplify site, signed out, and confirmed the old access token could no longer open the workspace. A second account received `404` when it requested the first account's private journey. The original account recovered its saved preferences and journey history in a fresh browser session.
- Triggered a dense-fog update on the deployed API and observed the worker apply it in CloudWatch. The connection moved to Critical, an in-app alert appeared, and the route had a feasible alternative. The scheduler advanced a separate replay automatically.
- Observed real Open-Meteo forecast data, private S3 simulation objects, and the encrypted SQS failure queue. Six deployed pages fit a 390-pixel viewport.
- Created and verified a temporary account with a real signup email, saved a journey with a fog-event history, and completed Cognito's hosted password reset with its emailed code. Signing in with the new password restored the same journey, history and transfer preference.
- A dedicated QA workspace triggered one SNS risk alert after the recipient confirmed the subscription. CloudWatch recorded one publish and one corresponding delivery, and the recipient confirmed the alert appeared in their inbox. The recipient address and test credentials are kept out of the repository.

## Preflight and deploy

1. Install AWS CLI v2, SAM CLI and Docker. Sign into an authorized profile. Check identity locally, region support, IAM permissions and available credits. Review [pricing](https://calculator.aws/) before creating anything. Budget for API requests, Lambda duration, on-demand DynamoDB, logs, dashboard, alarm, storage, events, Cognito, email and Amplify transfer. A foreground client polls approximately 720 times per hour. The optional minute schedule runs up to 1,440 times per day. It is disabled by default. No budget alerts are configured.
2. Run from repository root with Docker running. Use a dedicated stack and account. Inspect the packaged artifacts for secrets. Package only the backend directory. Keep credentials and databases outside it.

```powershell
aws sts get-caller-identity --profile rail-relay --query 'length(Account)'
sam validate --lint -t infrastructure/template.yaml
sam build --use-container -t infrastructure/template.yaml
sam deploy --guided --confirm-changeset --stack-name rail-relay-demo --profile rail-relay --region ap-southeast-2
```

Review generated roles, retained resources and the change set before approving. To enable simulation processing, set `EnableDemo=1` and `RunSchedule=ENABLED`. Set `PublicDemo=0` to keep the standard frontend on the public site. Leave `DemoOwner` empty initially. Confirm the API health endpoint using the `ApiBase` output. The stack also returns `AppId` and `WebOrigin`.

On Windows, the AWS CLI can package the SAM template without Docker or the SAM CLI. Use a fresh `.aws-sam/package` directory and a private deployment bucket in the stack's region. The active deployment was packaged this way.

```powershell
uv pip install --target .aws-sam/package --python-version 3.12 --python-platform x86_64-manylinux2014 --only-binary ':all:' --require-hashes --no-compile -r backend/requirements.txt
Copy-Item -LiteralPath backend/rail_relay -Destination .aws-sam/package -Recurse
python scripts/build-lambda-zip.py .aws-sam/package .aws-sam/lambda.zip
((Get-Content infrastructure/template.yaml -Raw).Replace('CodeUri: ../backend/', 'CodeUri: ./lambda.zip')) | Set-Content .aws-sam/template.yaml
aws cloudformation package --profile rail-relay --region ap-southeast-2 --template-file .aws-sam/template.yaml --s3-bucket $deploymentBucket --s3-prefix rail-relay-demo --output-template-file .aws-sam/packaged.yaml
aws cloudformation deploy --profile rail-relay --region ap-southeast-2 --stack-name rail-relay-demo --template-file .aws-sam/packaged.yaml --capabilities CAPABILITY_IAM --parameter-overrides EnableDemo=1 RunSchedule=ENABLED PublicDemo=0 --no-execute-changeset
```

Review the generated change set in CloudFormation before executing it and wait for the stack to complete. [AWS CLI CloudFormation package](https://docs.aws.amazon.com/cli/latest/reference/cloudformation/package.html)

3. Run `npm ci` in `apps/web`, then `./scripts/publish-amplify.ps1` from the repository root. The script publishes to `rail-relay` by default. Use `-Branch main` to update the original address. Use `-SourceRoot` to build an isolated checkout and `-ExpectedCommit` to pin the release to a Git commit. The script reads the stack outputs, builds with `VITE_API_URL`, uploads a ZIP with `index.html` at the root, and waits for Amplify to deploy. `/release.json` reports the source commit and whether the web checkout had additional changes. The template supplies the SPA rewrite and the exact HTTPS origins for API CORS and Cognito callbacks. Test `/login`, `/register`, `/auth/callback`, and a journey deep link. [Amplify manual deployment](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html)
4. Register a dedicated demo account. Verify guest isolation, account sign-in, journey creation and state in DynamoDB. Try manual fog, inspect the worker log version and S3 sample, compare alerts and switch trains. Check the scheduler's next tick, failed messages and CloudWatch. API operations live under /api. Local /docs lists payloads. A 401 indicates an expired token, 404 indicates an unavailable journey, 409 indicates conflicting state and 422 indicates invalid inputs.
5. For a consenting tester only, identify the workspace key in the table. It is `user:` followed by the SHA-256 of `<Cognito issuer>/<Cognito sub>`. Set `DemoOwner` to that exact key through a reviewed stack update. Create **one** SNS email subscription on the dedicated topic, confirm it in the recipient inbox, and check the topic has no other subscriptions. Trigger a new High or Critical event, check that the worker recorded delivery, and confirm receipt in the inbox. Reset `DemoOwner` when finished. Publishing follows a workspace write and the worker records delivery in a second write, so an interrupted publish needs manual reconciliation. [SNS email subscriptions](https://docs.aws.amazon.com/sns/latest/dg/sns-email-notifications.html)
6. Disable the schedule when idle. To retire the demo, export needed records and inspect the resources and change set first. Use sam delete --stack-name rail-relay-demo only with authorization. The table, user pool and bucket are retained for separate review and can continue to incur charges. Remove the test subscription and review any remaining build artifacts.

The template is for a bounded hackathon demonstration. Add durable delivery retries, per-user throttling, an authentication review, verified feed ingestion, train instance indexes and broader operational alarms before a public rollout.
