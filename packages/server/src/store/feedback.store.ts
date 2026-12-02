import type { FeedbackRecord } from '@feedback-intake-service/contracts';

/** DI token for the store. Tests override it to inspect what was persisted. */
export const FEEDBACK_STORE = 'FEEDBACK_STORE';

/**
 * In-memory store. No persistence; records are lost on restart.
 *
 * It would be swapped for a DynamoDB-backed store in production — the CDK
 * stack provisions the table. Keeping the interface narrow (`save`, `list`,
 * `get`) means the swap is a one-file change.
 */
export interface FeedbackStore {
  save(record: FeedbackRecord): void;
  list(): FeedbackRecord[];
  get(id: string): FeedbackRecord | undefined;
}

export class InMemoryFeedbackStore implements FeedbackStore {
  private readonly records = new Map<string, FeedbackRecord>();

  save(record: FeedbackRecord): void {
    this.records.set(record.id, record);
  }

  list(): FeedbackRecord[] {
    // Newest first — the dashboard expects a reverse-chronological feed.
    return Array.from(this.records.values()).sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt),
    );
  }

  get(id: string): FeedbackRecord | undefined {
    return this.records.get(id);
  }
}
