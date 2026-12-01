# PROJECT PLAN

## Overview

Build a small Feedback Intake Service that accepts freeform text, uses a single
AI call to extract structured content, validates the result against a
application defined schema, stores it in memory, and exposes it through a typed API
and a minimal dashboard.

### In scope

- 'FeedbackRecord' schema defined in Zod, used at every boundary (User input,
  AI output, Server response output).
- One AI call per submission. The AI model produces content(category,
  sentiment, severity, summary, suggestedAction). Server owns the envelope
  (id, submittedAt, rawText, status).
- API: `POST /api/feedback`, `GET /api/feedback`, `GET /api/feedback/:id`,
  `GET /api/feedback/stats`.
- In-memory store.
- Explicit handling of invalid AI model output: one retry, then fail with 422
  and do not persist.
- Minimal React dashboard: submit form, aggregate view by category, list of records.
- AWS CDK stack
- Two tests named to the Gherkin scenarios below.

### Out of scope

- User Authentication / Authorisation.
- Persistent storage.
- Real deployment, CI pipelines.
- Broad test coverage. Only the two scenarios below are proved with tests.
- UI polish, theming, responsive design.
- Editing and Deleting feedback. 
- Feedback status transitions.

### Risks

1. The AI might give a wrong category, skip a field, or wrap its answer in extra text. 
   Validate everything strictly and retry once before rejecting.
2. Someone could send malicious text to confuse the AI or waste API tokens. 
   The AI will only classify text, it never act on it and all output will be validated. 
   Length limits and rate limiting are planned.
3. If the server and dashboard define their own types separately, they'll drift over time. 
   Use one shared `contracts` package that both depend on.
4. Use an `AiExtractor` interface so swapping providers is a one-file change.
5. The in-memory store will clear when the server restarts. Expected for this exercise.
6. Random text or gibberish could pass validation and pollute the dashboard. 
   We can handle this with the two-step filter described below.

## Gibberish input filter

### Problem

The `other` category has two meanings today:

- Valid feedback that doesn't fit `bug`, `feature_request`, or `praise`.
- Gibberish, test strings, or off-topic text.

Accepting them pollutes analytics and spends AI tokens on input that was never a
feedback. 

### Solution - Two layer

**Layer 1 — Pre-AI character check**

Reject before the AI call if the text contains no recognisable word (fewer than
three consecutive letters). This catches `"asdf"`, `"123"`, `"!!!"` with zero
AI cost. Return `400 Bad Request` with `{ error: "text_not_meaningful" }`.

If no word of 3+ letters exists in text → 400, do not call AI

**Layer 2 — AI boolean/binary flag `isFeedback`**

Add one boolean field to the AI prompt and to `AiExtractionSchema`:

"isFeedback": true if the text is genuine product feedback, false if it is gibberish, or off-topic

If `isFeedback` is `false` after extraction, 
the service returns `400` with `{ error: "not_feedback" }` and does not persist the record.

Category `other` is reserved for real feedback that the AI could not place
into the named categories and it is no longer a catch-all for junk.

## Acceptance criteria (Gherkin)

```gherkin
Feature: Feedback intake

  Scenario: Valid submission produces a conforming record
    Given the AI extractor returns a well-formed result
    When a client POSTs feedback text to /api/feedback
    Then the service responds 201 with a FeedbackRecord
    And the record conforms to the FeedbackRecord Zod schema
    And the record is retrievable via GET /api/feedback/{id}

  Scenario: AI Model output that does not satisfy the contract
    Given the AI extractor returns a payload that fails Zod validation on every attempt
    When a client POSTs feedback text to /api/feedback
    Then the service responds 422 with a machine-readable error
    And no record is persisted
    And a subsequent GET /api/feedback returns an empty list
```

## Technology Stack

- React and TypeScript for the frontend.
- NestJS and TypeScript for the backend.
- OpenAI API for feedback analysis.
- Zod for schema definition and response validation.
- In-memory storage for feedback records.
- AWS CDK for infrastructure as code.