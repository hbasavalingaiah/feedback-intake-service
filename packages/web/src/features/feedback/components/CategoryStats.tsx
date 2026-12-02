import type { FeedbackStats } from '@feedback-intake-service/contracts';
import { StatCard, type StatItem } from '../../../components/ui/StatCard';
import { label } from '../labels';

function toItems(counts: Record<string, number>): StatItem[] {
  return Object.entries(counts).map(([key, value]) => ({
    label: label(key),
    value,
  }));
}

interface CategoryStatsProps {
  stats: FeedbackStats;
}

/** Aggregate view: four cards, one per dimension. */
export function CategoryStats({ stats }: CategoryStatsProps) {
  return (
    <div className="stats-grid">
      <StatCard
        title="By Category"
        tone="purple"
        items={toItems(stats.byCategory)}
      />
      <StatCard
        title="By Sentiment"
        tone="green"
        items={toItems(stats.bySentiment)}
      />
      <StatCard
        title="By Severity"
        tone="orange"
        items={toItems(stats.bySeverity)}
      />
      <StatCard
        title="By Status"
        tone="blue"
        items={toItems(stats.byStatus)}
      />
    </div>
  );
}
