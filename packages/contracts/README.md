# @feedback-intake-service/contracts

Zod schemas and inferred TypeScript types shared by the server and the
dashboard. Both import this package, so a contract change breaks both at
compile time instead of letting them drift.

Nothing to build or run: `package.json` points straight at `src/index.ts`, and
each consumer compiles it.

## Schemas

| Schema | Used for |
|---|---|
| `AiExtractionSchema` | What the model may return: `isFeedback`, `category`, `sentiment`, `severity`, `summary` (≤100), `suggestedAction` (≤280). Strict: extra keys fail. |
| `FeedbackRecordSchema` | The stored record. Adds the server-owned fields `id` (`fb_<ULID>`), `submittedAt`, `rawText`, `status`. Strict. |
| `SubmitFeedbackInputSchema` | `POST /api/feedback` body: `{ text }`, 1–5000 characters. Strict. |
| `FeedbackStatsSchema` | `GET /api/feedback/stats` response |
| `BadRequestErrorSchema` | 400: `invalid_input`, `text_not_meaningful`, `not_feedback` |
| `InvalidAiOutputErrorSchema` | 422: `invalid_ai_output` with Zod issues |
| `AiUnavailableErrorSchema` | 502: `ai_unavailable` |
| `NotFoundErrorSchema` | 404: `not_found` |

The model's output is only ever parsed against `AiExtractionSchema`. The
server then adds its own fields and parses the result against
`FeedbackRecordSchema` before storing it. `isFeedback` is a gate and is never
stored.

## Changing the contract

Edit `src/index.ts`, then from the repo root run:

```bash
npm test                                               # server acceptance tests
npm --workspace @feedback-intake-service/web run build # web type-check + build
```
