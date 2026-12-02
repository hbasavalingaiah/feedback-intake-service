import { useState } from 'react';
import { ErrorMessage } from '../../../components/ui/ErrorMessage';
import { submitErrorMessage } from '../hooks/useFeedback';

const MAX_LENGTH = 5000;

interface FeedbackFormProps {
  onSubmit: (text: string) => Promise<void>;
}

export function FeedbackForm({ onSubmit }: FeedbackFormProps) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(text);
      setText('');
    } catch (err) {
      setError(submitErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="feedback-form" onSubmit={handleSubmit}>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          // The error was about the previous text; editing makes it stale.
          if (error) setError(null);
        }}
        placeholder="Tell us what you think…"
        rows={4}
        maxLength={MAX_LENGTH}
        aria-label="Feedback text"
        required
      />
      <div className="feedback-form__row">
        <button type="submit" disabled={submitting || !text.trim()}>
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
        <span className="muted">
          {text.length} / {MAX_LENGTH}
        </span>
      </div>
      {error && <ErrorMessage message={error} />}
    </form>
  );
}
