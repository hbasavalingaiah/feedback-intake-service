import type {
  FeedbackCategory,
  FeedbackRecord,
  FeedbackSentiment,
  FeedbackSeverity,
} from '@feedback-intake-service/contracts';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { formatDate, label } from '../labels';

const SEVERITY_TONE: Record<FeedbackSeverity, BadgeTone> = {
  low: 'green',
  medium: 'orange',
  high: 'red',
};

const SENTIMENT_TONE: Record<FeedbackSentiment, BadgeTone> = {
  positive: 'green',
  neutral: 'neutral',
  negative: 'red',
};

const CATEGORY_TONE: Record<FeedbackCategory, BadgeTone> = {
  bug: 'red',
  feature_request: 'blue',
  praise: 'green',
  other: 'neutral',
};

interface FeedbackRowProps {
  record: FeedbackRecord;
}

export function FeedbackRow({ record: r }: FeedbackRowProps) {
  return (
    <tr>
      <td className="nowrap">
        <time dateTime={r.submittedAt}>{formatDate(r.submittedAt)}</time>
      </td>
      <td>
        <Badge tone={CATEGORY_TONE[r.category]}>{label(r.category)}</Badge>
      </td>
      <td>
        <Badge tone={SENTIMENT_TONE[r.sentiment]}>{r.sentiment}</Badge>
      </td>
      <td>
        <Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge>
      </td>
      {/* Hover shows the original text behind the AI summary. */}
      <td title={r.rawText}>{r.summary}</td>
      <td>{r.suggestedAction}</td>
      <td>{r.status}</td>
    </tr>
  );
}
