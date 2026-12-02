import { Card } from './components/ui/Card';
import { ErrorMessage } from './components/ui/ErrorMessage';
import { CategoryStats } from './features/feedback/components/CategoryStats';
import { FeedbackForm } from './features/feedback/components/FeedbackForm';
import { FeedbackList } from './features/feedback/components/FeedbackList';
import { useFeedback } from './features/feedback/hooks/useFeedback';

export function App() {
  const { records, stats, loadError, submit } = useFeedback();

  return (
    <main className="app">
      <header className="page-header">
        <h1>Feedback Intake</h1>
        <p className="muted">
          Share your thoughts, and let AI turn them into actionable insights.
        </p>
      </header>

      {loadError && <ErrorMessage message={loadError} />}

      <Card title="Submit feedback">
        <FeedbackForm onSubmit={submit} />
      </Card>

      <Card
        title="Aggregates"
        subtitle="Summary of feedback insights"
      >
        {stats ? (
          <CategoryStats stats={stats} />
        ) : (
          <p className="muted">No data available.</p>
        )}
      </Card>

      <Card title={`Records (${records.length})`}>
        <FeedbackList records={records} />
      </Card>
    </main>
  );
}
