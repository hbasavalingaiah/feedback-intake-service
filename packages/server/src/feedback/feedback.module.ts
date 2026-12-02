import { Logger, Module } from '@nestjs/common';
import {
  AI_EXTRACTOR,
  type AiExtractor,
} from '../ai/extractor.interface.js';
import { FakeAiExtractor } from '../ai/fake-extractor.js';
import { OpenAiExtractor } from '../ai/openai-extractor.js';
import {
  FEEDBACK_STORE,
  InMemoryFeedbackStore,
  type FeedbackStore,
} from '../store/feedback.store.js';
import { FeedbackController } from './feedback.controller.js';
import { FeedbackService } from './feedback.service.js';

function positiveInt(value: string | undefined): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/**
 * Picks the extractor from AI_PROVIDER:
 *   - "fake" (default, also when unset): offline keyword extractor, no key.
 *   - "openai": any OpenAI-compatible provider. OpenAI by default, Groq via
 *     OPENAI_BASE_URL (see .env.example). Needs OPENAI_API_KEY; a missing key
 *     stops the server rather than falling back to the fake.
 */
function createExtractorFromEnv(): AiExtractor {
  const provider = process.env.AI_PROVIDER || 'fake';

  if (provider === 'fake') {
    new Logger('FeedbackModule').warn(
      'Using the fake AI extractor (offline, keyword-based). Set AI_PROVIDER=openai for the real model.',
    );
    return new FakeAiExtractor();
  }

  if (provider !== 'openai') {
    throw new Error(
      `Unknown AI_PROVIDER "${provider}". Use "openai" or "fake".`,
    );
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    // Fail at startup, not on the first request.
    throw new Error(
      'OPENAI_API_KEY is not set. Add a key to .env, or set AI_PROVIDER=fake to run offline.',
    );
  }
  return new OpenAiExtractor({
    apiKey,
    model: process.env.OPENAI_MODEL || undefined,
    baseUrl: process.env.OPENAI_BASE_URL || undefined,
    timeoutMs: positiveInt(process.env.AI_TIMEOUT_MS),
    maxCompletionTokens: positiveInt(process.env.AI_MAX_COMPLETION_TOKENS),
    reasoningEffort: process.env.AI_REASONING_EFFORT || undefined,
  });
}

@Module({
  controllers: [FeedbackController],
  providers: [
    { provide: FEEDBACK_STORE, useClass: InMemoryFeedbackStore },
    { provide: AI_EXTRACTOR, useFactory: createExtractorFromEnv },
    {
      provide: FeedbackService,
      useFactory: (extractor: AiExtractor, store: FeedbackStore) =>
        new FeedbackService(extractor, store),
      inject: [AI_EXTRACTOR, FEEDBACK_STORE],
    },
  ],
})
export class FeedbackModule {}
