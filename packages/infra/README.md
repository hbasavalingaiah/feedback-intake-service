# @feedback-intake-service/infra

AWS CDK code describing how this service would run in AWS. **It is not
deployed.** `npm run synth` turns it into CloudFormation templates so the
code can be checked without an AWS account.

> **A note on my AWS experience.** I hadn't used AWS before this exercise.
> I learned the basics for it: what each service below is for, how CDK
> works, and the usual pattern for a small serverless web app. I've written
> down what each piece does and why, and listed the gaps I know about. I
> expect to be corrected on details in the interview, and I'd want a review
> from someone experienced before anything here was deployed.

## What IaC and CDK are

**Infrastructure as Code (IaC)** means describing cloud resources (servers,
databases, storage) in code files kept in the repo, instead of creating them
by hand in the AWS console. The setup can then be reviewed, versioned and
recreated exactly.

**AWS CDK** lets you write that description in TypeScript. CDK turns it into
a **CloudFormation template** (a JSON file that lists every resource), and
**CloudFormation** is the AWS service that creates, updates or deletes the
resources to match the template.

```
TypeScript (lib/feedback-intake-stack.ts)
   │  npm run synth
   ▼
CloudFormation template (cdk.out/*.template.json)
   │  cdk deploy   ← not done in this exercise
   ▼
Real resources in an AWS account
```

## The design

```
Browser ──> CloudFront ──┬── /*      ──> S3 bucket (dashboard files)
                         └── /api/*  ──> API Gateway ──> Lambda (NestJS server)
                                                           ├─> DynamoDB (records)
                                                           └─> Secrets Manager (AI key)
```

| Piece | AWS service | What it does here | Why this choice |
|---|---|---|---|
| Dashboard files | **S3** | Stores the built React files | The dashboard is static files; S3 is the standard place for them |
| Front door | **CloudFront** | CDN with HTTPS; sends `/api/*` to the API and everything else to S3 | One domain for both, the same as the Vite proxy locally, so no CORS setup |
| API | **API Gateway (HTTP API)** | Public HTTPS endpoint that calls the Lambda | The simpler, cheaper of API Gateway's two types; also where throttling is set |
| Server | **Lambda** | Runs the NestJS code when a request arrives | Billed per request; suits low, bursty traffic like a feedback form |
| Records | **DynamoDB** | Stores feedback records | See "Why a database" below |
| AI key | **Secrets Manager** | Holds the Groq/OpenAI key | Keeps the key out of code, templates and environment variables |
| Logs | **CloudWatch Logs** | Keeps Lambda logs for 7 days (dev) or 30 (prod) | Without a retention setting, logs are kept and billed forever |
| Permissions | **IAM** | The Lambda may read/write one table and read one secret, nothing else | "Least privilege": a bug or leak can only reach what it needs |

### Why a database (and not the in-memory store)

Lambda runs several copies of the server at once when traffic arrives, and
each copy has its own memory. With the in-memory store, a record saved by one
copy would be missing when the next request hits another, so the dashboard
would show different lists on each refresh. A shared DynamoDB table fixes
that. The server already has a `FeedbackStore` interface, so the code change
is one new class.

## Two environments: dev and prod

`bin/app.ts` creates the same stack twice with different settings:

| Setting | dev | prod |
|---|---|---|
| API throttle (requests/sec, burst) | 5 / 10 | 20 / 40 |
| Log retention | 7 days | 30 days |
| Table backups (point-in-time recovery) | off | on |
| Table kept if the stack is deleted | no | yes |

Same code, different settings, is what makes promotion possible (below).

## Run

```bash
# from the repo root, once
npm install

# build the server first: the stack packages packages/server/dist
npm run build

# generate the templates (no AWS account needed)
npm --workspace @feedback-intake-service/infra run synth
```

Output goes to `packages/infra/cdk.out/` (gitignored). Each
`FeedbackIntake-<env>.template.json` lists every resource for that
environment.

| Script (in this folder) | What it does |
|---|---|
| `npm run synth` | Generate the CloudFormation templates |
| `npm run typecheck` | Type-check the CDK code |

## Known gaps (what would stop a real deploy working)

I'm listing these rather than hiding them. Each is a small, understood piece
of work.

1. **No Lambda handler.** The server starts an HTTP listener
   (`app.listen()`). Lambda needs a handler function instead: a `lambda.ts`
   that wraps the Nest app with a library such as
   `@codegenie/serverless-express`.
2. **No DynamoDB store.** The table exists, but the server still uses the
   in-memory store. It needs a `DynamoFeedbackStore` implementing the
   existing `FeedbackStore` interface.
3. **The server doesn't read the secret.** It reads `OPENAI_API_KEY` from the
   environment. It would need to fetch the key from Secrets Manager at
   startup, using the secret ARN the stack passes in.
4. **The dashboard isn't uploaded.** Nothing copies `packages/web/dist` into
   the bucket. CDK's `BucketDeployment` would do it on deploy.
5. **Packaging is simplified.** The stack zips `packages/server/dist`, which
   doesn't include `node_modules` or the `contracts` package. A real build
   would bundle everything into one file, for example with CDK's
   `NodejsFunction` (esbuild).

## Deployment, promotion and rollback

How I understand it would work. This is the part I'd most want to discuss.

**Deploying.** `cdk deploy FeedbackIntake-dev` asks CloudFormation to make
the account match the template. CloudFormation works out what to create,
change or delete. If any step fails, it rolls the whole stack back to its
previous state automatically. Before deploying, `cdk diff` shows exactly
what would change.

**Promotion.** The same code goes through environments in order:

```
commit → synth + tests → deploy dev → check dev → manual approval → deploy prod
```

The usual tool is a pipeline (for example CDK Pipelines or GitHub Actions).
Prod only ever receives code that already ran in dev.

**Rollback.**
- *Infrastructure:* CloudFormation rolls back a failed deploy by itself. To
  undo a deploy that succeeded but turned out bad, redeploy the previous
  commit.
- *API code:* the safer approach I read about is to publish each Lambda
  deploy as a numbered version behind an alias, and shift traffic gradually
  (for example 10% for 5 minutes) with alarms on errors. If an alarm fires,
  traffic moves back to the previous version automatically. Not built here.
- *Data:* the prod table is kept even if the stack is deleted, and
  point-in-time recovery can restore it to any second in the last 35 days.

## What I'd learn and add next

- Close the five gaps above, then try a real deploy to a personal dev
  account.
- CloudWatch alarms on Lambda errors and API 5xx responses.
- A custom domain with an HTTPS certificate (Route 53 + ACM).
- The gradual-rollout setup described under Rollback.
