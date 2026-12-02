# Feedback Intake Service

Users submit freeform feedback. One AI call turns it into a structured record
(category, sentiment, severity, summary, suggested action), the record is
validated against a shared Zod contract, stored in memory, and shown on a
small dashboard.

| Package | What it is |
|---|---|
| [`packages/contracts`](packages/contracts/README.md) | Zod schemas and TypeScript types shared by server and web |
| [`packages/server`](packages/server/README.md) | NestJS API on port 3000 |
| [`packages/web`](packages/web/README.md) | React + Vite dashboard on port 5173 |
| [`packages/infra`](packages/infra/README.md) | AWS CDK stack describing how the service would run in AWS. **Not deployed**; `synth` only |

See also: [PLAN.md](PLAN.md) (scope and acceptance criteria),
[HARDENING.md](HARDENING.md), [DECISIONS.md](DECISIONS.md).

## Prerequisites

- **Node.js 20.12 or later.** The server loads `.env` with
  `process.loadEnvFile`, which older versions don't have. Developed on Node 25.
- **npm 9 or later** (workspaces).
- **No API key needed to try it.** By default the app runs with an offline
  fake AI (see below). For the real model you need a key for an
  OpenAI-compatible provider. The default is [Groq](https://console.groq.com),
  whose free plan needs no credit card: sign up, open **API Keys**, create a
  key (it starts with `gsk_`).

## Run locally

```bash
# 1. Install dependencies for all packages (run from the repo root)
npm install

# 2. Create your local config
cp .env.example .env          

# 3. Start the API (terminal 1) — http://localhost:3000
npm run dev:server

# 4. Start the dashboard (terminal 2) — http://localhost:5173
npm run dev:web
```

Open http://localhost:5173. Server must be running.

The server log shows `Using the fake AI extractor` when it's running offline.

### Using the real model

In `.env`, set `AI_PROVIDER=openai` and `OPENAI_API_KEY=gsk_...` (your Groq
key), then restart the server. In this mode the server refuses to start
without a key and prints `OPENAI_API_KEY is not set`.

## Tests

```bash
npm test
```

Runs the two acceptance tests from `PLAN.md`. They replace the AI extractor
with a stub, so **they need no API key and no network**.

| Test file | Gherkin scenario |
|---|---|
| `valid-submission-produces-conforming-record.spec.ts` | Valid submission produces a conforming record |
| `invalid-model-output-returns-422.spec.ts` | AI Model output that does not satisfy the contract |

## Build

```bash
npm run build                                          # server -> packages/server/dist
npm --workspace @feedback-intake-service/web run build # dashboard -> packages/web/dist
```

## Infrastructure (not deployed)

```bash
npm run build                                            # the stack packages the server build
npm --workspace @feedback-intake-service/infra run synth # templates -> packages/infra/cdk.out
```

No AWS account is needed. See [packages/infra/README.md](packages/infra/README.md)

## Configuration

All settings live in the root `.env` (gitignored). `.env.example` documents
each one.

| Variable | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `fake` (also when unset) | `fake` = offline ai extractor; `openai` = real model |
| `OPENAI_API_KEY` | — (required when `AI_PROVIDER=openai`) | Provider API key |
| `OPENAI_BASE_URL` | `https://api.groq.com/openai/v1` in `.env.example` | Any OpenAI-compatible API |
| `OPENAI_MODEL` | `openai/gpt-oss-20b` in `.env.example` | Model name at that provider |
| `AI_REASONING_EFFORT` | `low` | Sent only when set; leave empty for non-reasoning models such as `gpt-4o-mini` |
| `AI_MAX_COMPLETION_TOKENS` | `1024` | Token cap per call (includes hidden reasoning tokens) |
| `AI_TIMEOUT_MS` | `15000` | Per-call timeout |
| `PORT` | `3000` | Server port |

## What is real and what is stubbed

- **The AI is fake by default.** With `AI_PROVIDER=fake` (the `.env.example`
  default), `packages/server/src/ai/fake-extractor.ts` classifies text by
  keywords ("crash" → bug, "love" → praise, …) with no network and no key.
  It's predictable but not smart: it can't tell junk from feedback, and its
  summary is the first 100 characters of the text. Its answers still go
  through the same Zod validation as a real model's. Set
  `AI_PROVIDER=openai` with a key for real classification.
- **The tests use their own stub extractors** defined inside each test file,
  independent of the fake.
- **Storage is in memory.** Records are lost when the server restarts.

## API

| Method | Path | Success | Errors |
|---|---|---|---|
| `POST` | `/api/feedback` body `{ "text": "..." }` | `201` record | `400` `invalid_input` / `text_not_meaningful` / `not_feedback`, `422` `invalid_ai_output`, `502` `ai_unavailable` |
| `GET` | `/api/feedback` | `200` list, newest first | — |
| `GET` | `/api/feedback/stats` | `200` counts by category, sentiment, severity, status | — |
| `GET` | `/api/feedback/:id` | `200` record | `404` `not_found` |
