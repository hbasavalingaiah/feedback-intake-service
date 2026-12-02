import { z } from 'zod';

/** Checks the category is one of: bug, feature_request, praise, other. */
export const FeedbackCategorySchema = z.enum([
  'bug',
  'feature_request',
  'praise',
  'other',
]);
export type FeedbackCategory = z.infer<typeof FeedbackCategorySchema>;

/** Checks the sentiment is one of: positive, neutral, negative. */
export const FeedbackSentimentSchema = z.enum([
  'positive',
  'neutral',
  'negative',
]);
export type FeedbackSentiment = z.infer<typeof FeedbackSentimentSchema>;

/** Checks the severity is one of: low, medium, high. */
export const FeedbackSeveritySchema = z.enum(['low', 'medium', 'high']);
export type FeedbackSeverity = z.infer<typeof FeedbackSeveritySchema>;

/** Checks the status is one of: new, triaged, resolved. */
export const FeedbackStatusSchema = z.enum(['new', 'triaged', 'resolved']);
export type FeedbackStatus = z.infer<typeof FeedbackStatusSchema>;

/** Checks the model's answer: only the six content fields, valid values, length caps, no extra keys. */
export const AiExtractionSchema = z
  .object({
    // Layer 2 of the junk filter (see PLAN.md). false = gibberish / off-topic.
    isFeedback: z.boolean(),
    category: FeedbackCategorySchema,
    sentiment: FeedbackSentimentSchema,
    severity: FeedbackSeveritySchema,
    summary: z.string().trim().min(1).max(100),
    suggestedAction: z.string().trim().min(1).max(280),
  })
  .strict();
export type AiExtraction = z.infer<typeof AiExtractionSchema>;

/**
 * ULID format, prefixed with `fb_` as in the brief. Crockford base32,
 * 26 characters, no I, L, O, U.
 */
const ULID_RE = /^fb_[0-9A-HJKMNP-TV-Z]{26}$/;

/** Checks a stored record: server-set id, timestamp, raw text and status plus the model's content, no extra keys. */
export const FeedbackRecordSchema = z
  .object({
    id: z.string().regex(ULID_RE, 'id must look like fb_<ULID>'),
    submittedAt: z.string().datetime({ offset: true }),
    rawText: z.string().min(1).max(5000),
    category: FeedbackCategorySchema,
    sentiment: FeedbackSentimentSchema,
    severity: FeedbackSeveritySchema,
    summary: z.string().trim().min(1).max(100),
    suggestedAction: z.string().trim().min(1).max(280),
    status: FeedbackStatusSchema,
  })
  .strict();
export type FeedbackRecord = z.infer<typeof FeedbackRecordSchema>;

/** Checks the POST /api/feedback body: only `text`, 1–5000 characters after trimming. */
export const SubmitFeedbackInputSchema = z
  .object({
    text: z.string().trim().min(1, 'text is required').max(5000),
  })
  .strict();
export type SubmitFeedbackInput = z.infer<typeof SubmitFeedbackInputSchema>;

/** Checks the GET /api/feedback/stats response: non-negative counts per category, sentiment, severity and status. */
export const FeedbackStatsSchema = z.object({
  byCategory: z.record(FeedbackCategorySchema, z.number().int().nonnegative()),
  bySentiment: z.record(
    FeedbackSentimentSchema,
    z.number().int().nonnegative(),
  ),
  bySeverity: z.record(FeedbackSeveritySchema, z.number().int().nonnegative()),
  byStatus: z.record(FeedbackStatusSchema, z.number().int().nonnegative()),
});
export type FeedbackStats = z.infer<typeof FeedbackStatsSchema>;

/** Checks the 422 body: `invalid_ai_output`, a message, and the Zod issues from the model's answer. */
export const InvalidAiOutputErrorSchema = z.object({
  error: z.literal('invalid_ai_output'),
  message: z.string(),
  issues: z.array(
    z.object({
      path: z.array(z.union([z.string(), z.number()])),
      message: z.string(),
      code: z.string(),
    }),
  ),
});
export type InvalidAiOutputError = z.infer<typeof InvalidAiOutputErrorSchema>;

/** Checks the 400 body: `invalid_input`, `text_not_meaningful` or `not_feedback`, a message, optional issues. */
export const BadRequestErrorSchema = z.object({
  error: z.enum(['invalid_input', 'text_not_meaningful', 'not_feedback']),
  message: z.string(),
  issues: z
    .array(
      z.object({
        path: z.array(z.union([z.string(), z.number()])),
        message: z.string(),
        code: z.string(),
      }),
    )
    .optional(),
});
export type BadRequestError = z.infer<typeof BadRequestErrorSchema>;

/** Checks the 502 body: `ai_unavailable` and a message (the AI provider failed or timed out). */
export const AiUnavailableErrorSchema = z.object({
  error: z.literal('ai_unavailable'),
  message: z.string(),
});
export type AiUnavailableError = z.infer<typeof AiUnavailableErrorSchema>;

/** Checks the 404 body: `not_found` and the id that was requested. */
export const NotFoundErrorSchema = z.object({
  error: z.literal('not_found'),
  id: z.string(),
});
export type NotFoundError = z.infer<typeof NotFoundErrorSchema>;
