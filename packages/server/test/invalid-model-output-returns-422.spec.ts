/**
 * Scenario: AI Model output that does not satisfy the contract
 *
 *   Given the AI extractor returns a payload that fails Zod validation on every attempt
 *   When  a client POSTs feedback text to /api/feedback
 *   Then  the service responds 422 with a machine-readable error
 *   And   no record is persisted
 *   And   a subsequent GET /api/feedback returns an empty list
 *
 * Written test-first (red) in commit 6b56e01, before the implementation.
 */
import 'reflect-metadata';
import { InvalidAiOutputErrorSchema } from '@feedback-intake-service/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AI_EXTRACTOR, type AiExtractor } from '../src/ai/extractor.interface.js';
import { AppModule } from '../src/app.module.js';
import {
  FEEDBACK_STORE,
  InMemoryFeedbackStore,
} from '../src/store/feedback.store.js';

class AlwaysInvalidExtractor implements AiExtractor {
  public callCount = 0;

  async extract(): Promise<unknown> {
    this.callCount += 1;
    return {
      isFeedback: true,
      category: 'definitely-not-valid',
      sentiment: 'elated',
      // severity missing on purpose
      summary: '',
      suggestedAction: 42,
      stray: 'should not be here',
    };
  }
}

describe('Scenario: AI Model output that does not satisfy the contract', () => {
  let app: INestApplication;
  const extractor = new AlwaysInvalidExtractor();
  const store = new InMemoryFeedbackStore();

  beforeAll(async () => {
    // Dummy key so the real factory never fails; the extractor is overridden.
    process.env.OPENAI_API_KEY ??= 'test-key-not-used';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_EXTRACTOR)
      .useValue(extractor)
      .overrideProvider(FEEDBACK_STORE)
      .useValue(store)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('responds 422 with a machine-readable error, persists nothing, and GET /api/feedback returns an empty list', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/feedback')
      .send({ text: 'The export button does nothing on Safari.' });

    // Then the service responds 422 with a machine-readable error
    expect(res.status).toBe(422);
    const body = InvalidAiOutputErrorSchema.parse(res.body);
    expect(body.error).toBe('invalid_ai_output');
    expect(body.issues.length).toBeGreaterThan(0);

    // One retry, no third attempt
    expect(extractor.callCount).toBe(2);

    // And no record is persisted
    expect(store.list()).toHaveLength(0);

    // And a subsequent GET /api/feedback returns an empty list
    const listRes = await request(app.getHttpServer()).get('/api/feedback');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual([]);
  });
});
