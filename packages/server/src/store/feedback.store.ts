import type { FeedbackRecord } from '@feedback-intake-service/contracts';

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
    return [...this.records.values()];
  }

  get(id: string): FeedbackRecord | undefined {
    return this.records.get(id);
  }
}
