import type { AiExtraction } from '@feedback-intake-service/contracts';
import type { AiExtractor } from './extractor.interface.js';

/**
 * Deterministic, offline, keyword-driven extractor. Enabled with
 * AI_PROVIDER=fake.
 *
 * Why it exists:
 *   - Lets reviewers run the service with no network and no API key.
 *   - Gives a believable UX in the dashboard during local demos.
 *
 * The acceptance tests don't use it; they inject their own stubs.
 *
 * It is NOT an attempt to be clever. It is a stand-in that returns something
 * the contract will accept for any reasonable input. Its answer still goes
 * through the same AiExtractionSchema check as a real model's.
 */
export class FakeAiExtractor implements AiExtractor {
  async extract(text: string): Promise<AiExtraction> {
    const lower = text.toLowerCase();

    const category: AiExtraction['category'] = matchesAny(lower, [
      'bug',
      'broken',
      'crash',
      'error',
      'not working',
      'fails',
      "doesn't work",
    ])
      ? 'bug'
      : matchesAny(lower, [
            'feature',
            'add',
            'would like',
            'wish',
            'could you',
            'please support',
          ])
        ? 'feature_request'
        : matchesAny(lower, [
              'love',
              'great',
              'awesome',
              'thank',
              'excellent',
              'brilliant',
            ])
          ? 'praise'
          : 'other';

    const sentiment: AiExtraction['sentiment'] = matchesAny(lower, [
      'love',
      'great',
      'awesome',
      'thank',
      'excellent',
      'brilliant',
      'happy',
    ])
      ? 'positive'
      : matchesAny(lower, [
            'hate',
            'terrible',
            'awful',
            'broken',
            'crash',
            'angry',
            'frustrat',
          ])
        ? 'negative'
        : 'neutral';

    const severity: AiExtraction['severity'] = matchesAny(lower, [
      'crash',
      'data loss',
      'security',
      'cannot',
      'unable',
      'urgent',
      'blocker',
    ])
      ? 'high'
      : matchesAny(lower, [
            'slow',
            'annoying',
            'confusing',
            'sometimes',
            'intermittent',
          ])
        ? 'medium'
        : 'low';

    const summary = truncate(oneLine(text), 100);
    const suggestedAction = suggestionFor(category);

    return {
      // Junk is already rejected by the pre-AI check (no 3+ letter word);
      // keywords can't judge "is this feedback?", so treat the rest as feedback.
      isFeedback: true,
      category,
      sentiment,
      severity,
      summary,
      suggestedAction,
    };
  }
}

function matchesAny(haystack: string, needles: string[]): boolean {
  return needles.some((n) => haystack.includes(n));
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function suggestionFor(category: AiExtraction['category']): string {
  switch (category) {
    case 'bug':
      return 'Reproduce, file a defect ticket, and triage against current sprint.';
    case 'feature_request':
      return 'Capture as a product idea and link to the originating feedback.';
    case 'praise':
      return 'Share with the delivery team and close out with a thank-you.';
    case 'other':
      return 'Route to the on-call triager for manual classification.';
  }
}
