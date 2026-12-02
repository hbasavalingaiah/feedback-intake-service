/** DI token for the AI extractor. Tests override it with a stub. */
export const AI_EXTRACTOR = 'AI_EXTRACTOR';

/**
 * The only thing the rest of the system knows about the AI.
 *
 * Returning `unknown` is deliberate: the caller MUST validate with Zod before
 * trusting anything. Typing it as `AiExtraction` here would let callers skip
 * validation and would make the misbehaving-model test impossible to express
 * without `as` casts.
 *
 * Error contract for implementations:
 *   - Throw `AiProviderError` when the provider could not be reached or
 *     errored (network, timeout, HTTP 4xx/5xx). The service maps this to 502
 *     and does not retry.
 *   - Throw any other Error when the model answered but the answer is
 *     unusable (empty, truncated, not JSON). The service counts this as a
 *     contract violation, same as a Zod failure, and retries once.
 */
export interface AiExtractor {
  extract(text: string): Promise<unknown>;
}

export class AiProviderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AiProviderError';
  }
}
