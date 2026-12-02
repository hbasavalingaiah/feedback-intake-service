export type BadgeTone =
  | 'neutral'
  | 'purple'
  | 'green'
  | 'orange'
  | 'blue'
  | 'red';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
}

/** Small coloured pill */
export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
