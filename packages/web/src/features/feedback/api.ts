import type {
  FeedbackRecord,
  FeedbackStats,
} from '@feedback-intake-service/contracts';
import { http } from '../../lib/http';

export const submitFeedback = (text: string) =>
  http<FeedbackRecord>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });

export const listFeedback = () => http<FeedbackRecord[]>('/api/feedback');

export const getStats = () => http<FeedbackStats>('/api/feedback/stats');
