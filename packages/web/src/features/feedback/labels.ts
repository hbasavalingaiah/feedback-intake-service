/** "feature_request" -> "feature request" */
export function label(value: string): string {
  return value.replace(/_/g, ' ');
}

// Created once; uses the browser's locale, e.g. "2 Dec 2026" (en-GB)
// or "Dec 2, 2026" (en-US).
const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** ISO timestamp -> short readable date, no time. */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
