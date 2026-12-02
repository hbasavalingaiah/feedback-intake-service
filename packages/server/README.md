# @feedback-intake-service/server

NestJS API. Takes freeform feedback, makes one call to an OpenAI-compatible
model, validates the answer against the shared Zod contract, and stores valid
records in memory.

## Run

Run `npm install` from the repo root first, and copy `.env.example` to the
root `.env` (see the [root README](../../README.md#run-locally)). As copied,
it uses the offline fake AI, so no key is needed.

```bash
# from the repo root
npm run dev:server

# or from this folder
npm run start:dev
```

The API listens on http://localhost:3000 (`PORT` in `.env`). The server reads
`.env` from this folder or the repo root at startup, so restart it after
changing `.env`.

`AI_PROVIDER` picks the extractor: `fake` (the default, also when unset;
offline, keyword-based, logs a warning at startup) or `openai` (the real
model). In `openai` mode the server exits immediately if `OPENAI_API_KEY` is
missing; it never falls back to the fake on its own.

## Scripts (run in this folder)

| Script | What it does |
|---|---|
| `npm run start:dev` | Start with watch mode (restarts on code changes) |
| `npm start` | Start once |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled `dist/main.js` (build first) |
| `npm test` | Run the two acceptance tests once (no API key or network needed) |
| `npm run test:watch` | Re-run tests on change |

`npm test` does not type-check, because Vitest strips types without checking
them. To type-check, run `npx tsc -p tsconfig.build.json --noEmit`.

## Structure

```
src/
  main.ts                  loads .env, boots Nest
  app.module.ts
  feedback/
    feedback.controller.ts HTTP only: parses the body, maps outcomes to status codes
    feedback.service.ts    junk filter, retry gate, builds and stores the record
    feedback.module.ts     wiring; builds the extractor from .env
  ai/
    extractor.interface.ts AiExtractor interface, AiProviderError, AI_EXTRACTOR token
    openai-extractor.ts    one chat completion (JSON mode) to any OpenAI-compatible API
    fake-extractor.ts      offline keyword extractor for AI_PROVIDER=fake
  store/
    feedback.store.ts      FeedbackStore interface, in-memory implementation, FEEDBACK_STORE token
test/
  valid-submission-produces-conforming-record.spec.ts
  invalid-model-output-returns-422.spec.ts
```

## Submit flow

1. The body is parsed with `SubmitFeedbackInputSchema` → `400 invalid_input`.
2. Text with no 3+ letter word is rejected before the AI call →
   `400 text_not_meaningful`.
3. One model call, validated with `AiExtractionSchema`.
4. If the answer breaks the contract, one retry. A second failure →
   `422 invalid_ai_output`; nothing is stored.
5. If the provider fails (timeout, network, HTTP error) → `502
   ai_unavailable`, no retry.
6. If the model says `isFeedback: false` → `400 not_feedback`.
7. The server adds `id`, `submittedAt`, `rawText` and `status: "new"`,
   re-validates the full record, and stores it → `201`.

## Tests

Both tests boot the full Nest app and send requests through supertest. They
override the `AI_EXTRACTOR` token with a stub defined inside the test file;
the 422 test also overrides `FEEDBACK_STORE` to check nothing was saved.
