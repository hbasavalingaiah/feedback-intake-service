# DECISIONS

The main choices I made and why, what doesn't work yet, and where AI wrote
code versus where I decided.

## Project structure

- **One repo, four packages:** `contracts`, `server`, `web` and `infra`, using
  npm workspaces. The data shapes (Zod schemas) live in `contracts`, and both
  the server and the dashboard use them. If a shape changes, both stop
  compiling until they're updated, so they can't quietly disagree.
- **NestJS for the server.** NestJS was required by the project brief. Its
  Angular-inspired structure felt familiar because I already know Angular.
- **Modern JavaScript modules (ESM).** The server is configured to use ESM
  (`"type": "module"` and TypeScript's `NodeNext` mode). Relative imports use
  `.js` extensions so they resolve in the compiled output.
- **Vitest instead of Jest for tests.** Jest couldn't load NestJS 12's modules
  without some setup; Vitest handles them directly.
- **In-memory storage**, as the brief allows. It sits behind a small
  `FeedbackStore` interface.

## Dashboard

- **React and Vite, no UI library.** The brief asks for functional over
  polished. Plain CSS was enough.
- **Shared pieces kept apart from feedback pieces.** `components/ui/` has
  generic building blocks (`Badge`, `Card`, `StatCard`, `ErrorMessage`) that
  know nothing about feedback. `features/feedback/` has everything
  feedback-specific. A second feature would get its own folder.
- **All data handling in one hook.** `useFeedback` loads the records and
  counts, submits feedback, and reloads both afterwards. `App.tsx` only lays
  out the page.
- **Errors are matched by code, not by message.** Each server error has a
  code like `not_feedback`, and the dashboard shows its own sentence for
  each. The server can reword its messages without breaking the dashboard.
- **No extra data-fetching tools.** With three API calls, a small `fetch`
  wrapper and one hook are easier to follow than a generic hook or a library
  like React Query.
- **Same types as the server.** The dashboard imports its types from
  `contracts`, so a change there breaks the dashboard build too.
- **Colour has meaning.** Badges colour severity (low green, high red),
  sentiment and category, so the table is easy to scan.

## Infrastructure

I hadn't used AWS before this exercise. I learned the basics and chose the
most common setup with the help of AI.
`packages/infra/README.md` explains each AWS service in plain words.
The CDK code describes a target architecture; it is not deployed, and several
integrations needed to run it end to end are not implemented yet.

- **AWS CDK in TypeScript**, as the brief prefers. It turns the code into a
  CloudFormation template; nothing is deployed.
- **Lambda and API Gateway for the planned server deployment.** Lambda only
  runs, and costs money, when a request arrives, which suits a low-traffic
  feedback form. I considered a container (Fargate), which needs less code
  change but costs money all the time. The Lambda handler and packaging still
  need work before this can run.
- **A DynamoDB table for planned persistent storage.** Lambda can run several
  copies of the server at once, each with its own memory, so in-memory storage
  would give each copy a different list. The table is provisioned in the CDK
  design, but the server still uses its in-memory store.
- **CloudFront in front of the planned dashboard and API.** The CDK configures
  `/api/*` to route to API Gateway and other requests to the dashboard bucket,
  like the Vite proxy locally. One address for both means no CORS setup. The
  dashboard upload and working Lambda integration are still pending.
- **The AI key in Secrets Manager.** The stack creates a secret without
  embedding the key in code or templates and grants the Lambda role permission
  to read it. The server does not fetch the secret yet, so this is not wired
  into runtime configuration.
- **A request limit at API Gateway**, because every submission costs an AI
  call. This is a stage-level throttle; it is not a per-user limit.
- **The same setup for dev and prod**, with different settings: request
  limits, how long logs are kept, backups, and whether data is kept if the
  stack is deleted. The intention is to test the same code in dev before
  promoting it to prod; a deployment pipeline is not included.

## Data shapes (schemas)

- **Two separate schemas.** `AiExtractionSchema` covers what the AI may
  return: `isFeedback`, `category`, `sentiment`, `severity`, `summary` and
  `suggestedAction`. `FeedbackRecordSchema` is what gets stored, and adds
  the fields the server fills in: `id`, `submittedAt`, `rawText` and
  `status`. The AI's answer is only ever checked against the first one.
- **I added `rawText` to the record.** Without the original text, staff can
  compare the AI’s classification with the original submission.
- **I added `isFeedback` to the AI's answer only.** It's a yes/no gate, not
  feedback, so it's removed before saving. This lets `other` mean "real feedback
  that fits no category" instead of "anything, including junk".
- **Length limits:** the summary is at most 100 characters (one line on the
  dashboard), the suggested action at most 280.
- **Extra fields are rejected** (`.strict()`). If I ever want to allow new
  fields, I'll do it on purpose.
- **IDs look like `fb_` plus a ULID**, as in the brief's example. ULIDs sort
  by creation time and are easy to read in logs.

## How the server handles the AI

- **The AI's answer starts as "unknown".** The code can't use it until it
  has passed the schema check, so nobody can skip validation by accident.
- **One retry, then 422.** The options I considered:
  1. Fail right away: cheapest, but wasteful when the AI just had a bad
     moment.
  2. Retry once: a balance between the extra AI-call cost and the chance that
     a second attempt produces a valid answer.
  3. Save the feedback for a person to review: best for users, but needs a
     schema and UI change.
- **If the AI provider is down, 502 and no retry.** A bad answer might be
  fixed by asking again; a provider that's down or out of credit usually
  isn't.
- **A cheap check before the AI.** Text with no real word never reaches the
  AI, which saves a call on obvious junk.
- **One AI connector, provider chosen by settings.** The server talks to any
  service that uses OpenAI's request format. The URL, model and key come
  from `.env`. The default is Groq (`openai/gpt-oss-20b`), whose free plan
  needs no credit card; OpenAI can also be used by changing the configuration.
  I switched to Groq when the OpenAI account ran out of credit (HTTP 429,
  `insufficient_quota`).
- **A fake AI by default; the real model only when asked for.** Reviewers
  can't run the app without an API key, and I can't share mine. So unless
  `AI_PROVIDER=openai` is set, the server uses a keyword-based fake that
  needs no key or network. Once you ask for the real model, a missing key
  stops the server instead of silently using the fake, so a broken setup
  can't go unnoticed. The fake's answers go through the same schema check,
  and the server logs a warning while it's in use. 
- **The tests use their own small stubs**, not the fake, so changing the
  fake's keywords can't break them.
- **Plain `fetch` instead of the OpenAI library.** The server makes one
  simple request; the library would add a dependency for little benefit.

## Tests

- **Two tests, one per Gherkin scenario in `PLAN.md`:**
  `valid-submission-produces-conforming-record.spec.ts` and
  `invalid-model-output-returns-422.spec.ts`. The brief asks for targeted
  tests at the contract boundary, not broad coverage.
- **Written test-first.** The failing test for bad AI output was committed
  before the code that makes it pass.
- **They test the real app.** Each test starts the whole server, swaps in a
  stub AI and sends real HTTP requests. So the real validation and error handling are covered.

## What doesn't work yet (known limitations)

- **The AWS stack is not deployable end to end yet.** The Lambda handler,
  complete server packaging, DynamoDB store, Secrets Manager retrieval, and
  dashboard upload are still pending; see `packages/infra/README.md`.
- **My AWS knowledge is new.** The design follows documented patterns; I'd
  want someone experienced to review it before a real deploy.
- **No test with the real AI.**
- **The dashboard doesn't update by itself.** It reloads after your own
  submission, not when someone else submits.
- **The retry sends the same request again.** It doesn't tell the AI what was
  wrong with its first answer. That might fix more cases, but it makes the
  instructions more complex.
- **Data is lost when the server restarts**, because storage is in memory,
  as the brief allows.

## Where AI helped vs where I decided

AI wrote most of the code as per my instructions, and I reviewed and edited where needed:
- The schemas (I chose the fields, the length limits and strict
  mode).
- FeedbackService, the controller, the AI connector and both tests.
- The dashboard components and CSS, built to a folder structure and an
  aggregate-view design I specified.
- `packages/infra` was AI built. As someone new to AWS, I used AI to do
  the common setup and I went through the setup.
- Formatting of README and other md files.

My decisions:
- The monorepo layout and the shared `contracts` package.
- The scope, the Gherkin scenarios and the test names.
- Splitting the AI's answer from the stored record (two schemas), so the
  server owns the id, timestamp, raw text and status.
- The retry rule: once, then refuse without saving.
- The two-step junk filter and the `isFeedback` flag.
- The offline fake as the default, so reviewers can run the app without a key.
- NestJS, Vitest and ESM.
- The dashboard structure, the aggregate-view design, and keeping HTTP
  handling simple (no generic fetch hook).


## What I would do with more time

- **Save failed submissions for a person to review**, end to end: a
  "needs review" status in the schema, a small review screen, and a test.
- **Manage record's status.** The schema already has `new`,
  `triaged` and `resolved`, and the dashboard counts them, but every record
  stays `new` because nothing can change it.
- **Broad test coverage** 
- **Tell the AI what was wrong when retrying.** Sending the validation
  errors with the retry might fix more bad answers than asking the same
  question twice.
