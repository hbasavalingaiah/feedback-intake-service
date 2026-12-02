import type { FeedbackRecord } from '@feedback-intake-service/contracts';
import { FeedbackRow } from './FeedbackRow';

interface FeedbackListProps {
  records: FeedbackRecord[];
}

export function FeedbackList({ records }: FeedbackListProps) {
  if (records.length === 0) {
    return <p className="muted">No feedback yet.</p>;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Category</th>
            <th>Sentiment</th>
            <th>Severity</th>
            <th>Summary</th>
            <th>Suggested action</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <FeedbackRow key={r.id} record={r} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
