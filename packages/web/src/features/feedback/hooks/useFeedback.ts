import type {
  FeedbackRecord,
  FeedbackStats,
} from '@feedback-intake-service/contracts';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../lib/http';
import { getStats, listFeedback, submitFeedback } from '../api';

/** One user-facing sentence per server error code. */
const SUBMIT_ERRORS: Record<string, string> = {
  invalid_input: 'Feedback must be between 1 and 5000 characters.',
  text_not_meaningful: 'Please write at least one real word.',
  not_feedback: "That doesn't look like product feedback. Try describing what happened.",
  invalid_ai_output:
    "We couldn't analyse that feedback right now. Try rephrasing it.",
  ai_unavailable: 'The AI service is unavailable. Please try again shortly.',
  network_error: 'Could not reach the server.',
};

export function submitErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return SUBMIT_ERRORS[err.code] ?? err.message;
  return 'Submission failed.';
}

/** Loads records + stats, submits feedback, and refreshes both after a submit. */
export function useFeedback() {
  const [records, setRecords] = useState<FeedbackRecord[]>([]);
  const [stats, setStats] = useState<FeedbackStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, s] = await Promise.all([listFeedback(), getStats()]);
      setRecords(list);
      setStats(s);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load feedback.');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Throws ApiError on failure; the form shows the message. */
  const submit = useCallback(
    async (text: string) => {
      await submitFeedback(text);
      await refresh();
    },
    [refresh],
  );

  return { records, stats, loadError, submit };
}
