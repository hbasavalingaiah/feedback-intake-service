import { z } from 'zod';

export const FeedbackRecordSchema = z
  .object({
    id: z.string(),
    submittedAt: z.string(),
    rawText: z.string(),
    category: z.enum(['bug', 'feature_request', 'praise', 'other']),
    sentiment: z.enum(['positive', 'neutral', 'negative']),
    severity: z.enum(['low', 'medium', 'high']),
    summary: z.string(),
    suggestedAction: z.string(),
    status: z.enum(['new', 'triaged', 'resolved']),
  })
  .strict();

export type FeedbackRecord = z.infer<typeof FeedbackRecordSchema>;