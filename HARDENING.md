# HARDENING

What I did to make the service resilient after first making it work, and what
I would add before it went anywhere near production.

## What I tightened

- **Bad AI answers are never saved.** Every answer from the AI is checked
  against a schema (`AiExtractionSchema`). If it fails, the server asks once
  more. If the second answer also fails, the server returns
  **422 `invalid_ai_output`** with the problem details and saves nothing.
  This is the second Gherkin scenario, and its test was committed before the
  code that makes it pass (`6b56e01`).
- **"Bad answer" and "no answer" are handled differently.**
  - *The AI answered badly:* a wrong value, a missing or extra field, text
    that's too long, broken JSON, an empty or cut-off answer, or a refusal.
    The next answer may be fine, so the server retries once, then returns 422.
  - *The AI provider didn't answer:* a timeout, a network error, or an HTTP
    error such as a bad key (401), no credit (429) or an outage (5xx). The
    server returns **502 `ai_unavailable`** straight away, because retrying
    a second later would usually fail the same way.
- **The server fills in the record's own fields.** The AI never sets `id`,
  `submittedAt`, `rawText` or `status`; the server does. Before saving, the
  whole record is checked once more, so a bug in the server's own code shows
  up as an error (500) instead of quietly saving bad data.
- **Extra fields are rejected.** The schemas use `.strict()`, so if the AI or
  a client sends fields that aren't in the contract, the request fails
  instead of the extra fields being silently ignored.
- **Input limits.** The submitted text must be 1 to 5000 characters, or the
  server returns **400 `invalid_input`**. The AI's summary may be at most 100
  characters and its suggested action at most 280.
- **Junk is filtered twice.** First, text with no real word (no 3 letters in
  a row, like "!!!" or "123") is rejected before calling the AI, which costs
  nothing: **400 `text_not_meaningful`**. Second, the AI says whether the
  text is real feedback (`isFeedback`). If not, the server returns
  **400 `not_feedback`** and saves nothing.
- **Users don't see internal details.** Error details from the AI provider
  and the AI's raw replies are never sent to the browser. The user gets a
  short, fixed message; the server log records what went wrong.
- **No secrets or user text in logs.** The API key and the user's feedback
  text are never written to the server log.
- **Bad config is caught at startup.** With `AI_PROVIDER=openai`, the server
  won't start without an API key, and it won't start if `AI_PROVIDER` has an
  unknown value. The offline fake is the default, but once you ask for the
  real model, a missing key is an error; the server never quietly switches
  back to the fake.
- **Secrets out of git.** Real API keys live only in `.env`, which git
  ignores; `.env.example` has no real values.
- **The dashboard shows the real reason for a failure.** Each server error
  has a code (`invalid_input`, `text_not_meaningful`, `not_feedback`,
  `invalid_ai_output`, `ai_unavailable`, or a network failure), and the form
  shows a matching sentence the user can act on.

## What I would add before production

1. **Keep failed submissions instead of dropping them.** Today, if the AI
   gives a bad answer twice, the feedback is rejected and lost. Instead, I'd
   save it with a status like "needs review" so a person can classify it.
2. **Limit how often someone can submit.** Every submission costs an AI
   call. The CDK defines a stage-wide API Gateway throttle, but that does not
   limit each user separately. Add per-user limits if authentication is added,
   or choose another identity such as IP address for anonymous submissions.
3. **Monitoring and alerts.** Track how often the AI gives bad answers or
   is unavailable, and how long calls take. Send an alert if bad answers
   suddenly increase. That's usually the first sign the model's behaviour
   has changed.
4. **Prevent duplicate submissions.** If a user's network drops and the
   browser sends the same feedback twice, it should be saved once, not
   twice. The client sends a unique key with each submission, and the server
   ignores repeats.
5. **Automatic checks before merging code (CI).** On each pull request,
   type-check/build the server, web app and infrastructure package, then run
   the two server tests. Require those checks to pass in branch protection so
   a failing change cannot be merged.
6. **End-to-end tests.** Tests that open the real dashboard in a browser,
   submit feedback and check the result, using a stub AI so they're fast
   and free.
7. **Protect personal data beyond logging.** Feedback may contain identifying
   details. The server avoids logging submitted text, but a production system
   also needs access controls, a retention policy, and a reliable way to find
   and delete a person's records.
8. **Improve dashboard status feedback.** Show an explicit success
   confirmation; distinguish loading, no records, and load failure, with a
   way to retry.
9. **Improve accessibility.** Review the dashboard against WCAG 2.2 Level AA.
   Check keyboard navigation, visible focus, contrast, labels, and screen-reader
   announcements for errors and status updates.
## Why these were left out of this exercise

Each item is manageable on its own, but implementing and testing them together
would take longer than the 4–5 hours this exercise allows. Some also depend on
details the brief did not specify, such as the monitoring platform,
authentication approach, or deployment target. Those choices affect the
implementation, so selecting them without that context could lead to rework.

I spent the time on what the exercise is about: making sure nothing the AI
returns gets stored unless it passes validation, with clear errors when it
doesn't.
