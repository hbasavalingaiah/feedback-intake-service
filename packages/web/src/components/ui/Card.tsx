interface CardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/** Bordered section with a title row. */
export function Card({ title, subtitle, children }: CardProps) {
  return (
    <section className="card">
      <header className="card__header">
        <div>
          <h2 className="card__title">{title}</h2>
          {subtitle && <p className="card__subtitle">{subtitle}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}
