import {
  AiExtractionSchema,
  FeedbackRecordSchema,
  type AiExtraction,
  type FeedbackRecord,
  type FeedbackStats,
  type InvalidAiOutputError,
} from '@feedback-intake-service/contracts';
import { ulid } from 'ulid';
import {
  AiProviderError,
  type AiExtractor,
} from '../ai/extractor.interface.js';
import type { FeedbackStore } from '../store/feedback.store.js';

type ContractIssue = InvalidAiOutputError['issues'][number];

export type SubmitOutcome =
  | { ok: true; record: FeedbackRecord }
  | { ok: false; reason: 'text_not_meaningful' }
  | { ok: false; reason: 'not_feedback' }
  | { ok: false; reason: 'invalid_ai_output'; issues: ContractIssue[] }
  | { ok: false; reason: 'ai_unavailable'; message: string };

type AttemptResult =
  | { ok: true; value: AiExtraction }
  | { ok: false; issues: ContractIssue[] };

/** Layer 1 of the junk filter: at least one run of 3+ letters, any script. */
const MEANINGFUL_TEXT_RE = /\p{L}{3,}/u;

/**
 * Holds the invariant: every FeedbackRecord in the store conforms to the
 * schema.
 *
 * Submission flow:
 *   1. Pre-AI check. No 3+ letter word -> reject, zero AI cost.
 *   2. Ask the extractor (one model call).
 *   3. Validate the response against `AiExtractionSchema` (strict).
 *   4. Contract violation -> retry once. Second violation -> refuse, persist
 *      nothing, return the Zod issues.
 *   5. Provider failure (timeout, HTTP error) -> refuse with ai_unavailable,
 *      no retry.
 *   6. Valid but `isFeedback: false` -> refuse with not_feedback.
 *   7. Otherwise build the record. id, submittedAt, rawText and status come
 *      from this code, never from the model.
 *
 * Plain class with no Nest decorators; the module builds it with a factory.
 */
export class FeedbackService {
  constructor(
    private readonly extractor: AiExtractor,
    private readonly store: FeedbackStore,
  ) {}

  async submit(rawText: string): Promise<SubmitOutcome> {
    if (!MEANINGFUL_TEXT_RE.test(rawText)) {
      return { ok: false, reason: 'text_not_meaningful' };
    }

    let extraction: AttemptResult;
    try {
      extraction = await this.extractWithOneRetry(rawText);
    } catch (err) {
      if (err instanceof AiProviderError) {
        return { ok: false, reason: 'ai_unavailable', message: err.message };
      }
      throw err;
    }

    if (!extraction.ok) {
      return {
        ok: false,
        reason: 'invalid_ai_output',
        issues: extraction.issues,
      };
    }

    // `isFeedback` is a gate, not part of the record.
    const { isFeedback, ...content } = extraction.value;
    if (!isFeedback) {
      return { ok: false, reason: 'not_feedback' };
    }

    // Parsing the assembled record catches envelope bugs (bad id, bad
    // timestamp) as a 500 instead of storing bad data.
    const record = FeedbackRecordSchema.parse({
      id: `fb_${ulid()}`,
      submittedAt: new Date().toISOString(),
      rawText,
      ...content,
      status: 'new',
    } satisfies FeedbackRecord);

    this.store.save(record);
    return { ok: true, record };
  }

  list(): FeedbackRecord[] {
    return this.store.list();
  }

  get(id: string): FeedbackRecord | undefined {
    return this.store.get(id);
  }

  stats(): FeedbackStats {
    const records = this.store.list();
    const stats: FeedbackStats = {
      byCategory: { bug: 0, feature_request: 0, praise: 0, other: 0 },
      bySentiment: { positive: 0, neutral: 0, negative: 0 },
      bySeverity: { low: 0, medium: 0, high: 0 },
      byStatus: { new: 0, triaged: 0, resolved: 0 },
    };
    for (const r of records) {
      stats.byCategory[r.category] = (stats.byCategory[r.category] ?? 0) + 1;
      stats.bySentiment[r.sentiment] =
        (stats.bySentiment[r.sentiment] ?? 0) + 1;
      stats.bySeverity[r.severity] = (stats.bySeverity[r.severity] ?? 0) + 1;
      stats.byStatus[r.status] = (stats.byStatus[r.status] ?? 0) + 1;
    }
    return stats;
  }

  private async extractWithOneRetry(text: string): Promise<AttemptResult> {
    const first = await this.tryExtract(text);
    if (first.ok) return first;
    return this.tryExtract(text);
  }

  /** Throws AiProviderError (no retry); everything else becomes issues. */
  private async tryExtract(text: string): Promise<AttemptResult> {
    let raw: unknown;
    try {
      raw = await this.extractor.extract(text);
    } catch (err) {
      if (err instanceof AiProviderError) throw err;
      return {
        ok: false,
        issues: [
          {
            code: 'custom',
            path: [],
            message: err instanceof Error ? err.message : 'extractor failed',
          },
        ],
      };
    }

    const parsed = AiExtractionSchema.safeParse(raw);
    if (parsed.success) return { ok: true, value: parsed.data };
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({
        path: i.path,
        message: i.message,
        code: i.code,
      })),
    };
  }
}
