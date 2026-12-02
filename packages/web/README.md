# @feedback-intake-service/web

React + Vite dashboard: a submit form, an aggregate view (counts by category,
sentiment, severity and status) and a table of records.

## Run

Run `npm install` from the repo root first. The API must be running on port
3000 (`npm run dev:server` from the root); Vite proxies `/api` to it.

```bash
# from the repo root
npm run dev:web

# or from this folder
npm run dev
```

Open http://localhost:5173.

## Scripts (run in this folder)

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload on port 5173 |
| `npm run build` | Type-check (`tsc --noEmit`), then build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally |

There are no web tests; the brief asks for tests at the contract boundary,
which live in the server.

## Structure

```
src/
  main.tsx                 mounts <App />
  App.tsx                  page layout only, no logic
  styles.css
  components/ui/           generic, no feedback knowledge
    Badge.tsx              coloured pill
    Card.tsx               section with title, subtitle, icon
    StatCard.tsx           tinted card: icon + title, label/count rows
    ErrorMessage.tsx
  features/feedback/       everything specific to feedback
    api.ts                 submit, list, stats
    labels.ts              "feature_request" -> "feature request"
    hooks/useFeedback.ts   loads list + stats, submits, refreshes
    components/
      FeedbackForm.tsx     textarea + submit, per-error-code messages
      FeedbackList.tsx     records table
      FeedbackRow.tsx      one record; colour-coded badges
      CategoryStats.tsx    the aggregate view
  lib/http.ts              fetch + JSON; returns the body, throws ApiError (with the server's error code) on failure
```

Types come from `@feedback-intake-service/contracts`, the same package the
server uses.

## Error messages

`lib/http.ts` returns the response body, or throws an `ApiError` whose `code`
is the server's `error` field (or `network_error`). `useFeedback.ts` maps each
code to the sentence shown under the form. To change the wording, edit
`SUBMIT_ERRORS` there.
