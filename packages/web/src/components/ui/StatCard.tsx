import { Badge, type BadgeTone } from './Badge';

export interface StatItem {
  label: string;
  value: number;
}

interface StatCardProps {
  title: string;
  tone: Exclude<BadgeTone, 'neutral' | 'red'>;
  items: StatItem[];
}

/** Tinted card: title, then one "label  count" row per item. */
export function StatCard({ title, tone, items }: StatCardProps) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      <div className="stat-card__header">
        <h3 className="stat-card__title">{title}</h3>
      </div>
      <ul className="stat-card__list">
        {items.map((item) => (
          <li key={item.label}>
            <span>{item.label}</span>
            <Badge tone={tone}>{item.value}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
