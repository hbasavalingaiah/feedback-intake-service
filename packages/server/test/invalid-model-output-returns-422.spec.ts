
/**
 * Scenario: Invalid AI output is rejected and not persisted.
 *
 * Given the AI extractor returns an invalid payload on every attempt
 * When a client submits feedback to POST /api/feedback
 * Then the service responds with HTTP 422 and a machine-readable error
 * And the extractor is called exactly twice
 * And no feedback record is persisted
 * And a subsequent GET /api/feedback returns an empty list
 *
 */
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import type { AiExtractor } from '../src/ai/extractor.interface';
import { InMemoryFeedbackStore } from '../src/store/feedback.store';

class InvalidExtractor implements AiExtractor {
  public callCount = 0;

  async extract(): Promise<unknown> {
    this.callCount += 1;

    return {
      category: 'invalid',
      sentiment: 'happy',
      // severity intentionally missing
      summary: '',
      suggestedAction: 42,
      unexpected: 'should not be here',
    };
  }
}

describe('invalid model output returns 422', () => {
  let app: INestApplication;
  let extractor: InvalidExtractor;
  let store: InMemoryFeedbackStore;

  beforeAll(async () => {
    extractor = new InvalidExtractor();
    store = new InMemoryFeedbackStore();

    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider('AI_EXTRACTOR')
      .useValue(extractor)
      .overrideProvider('FEEDBACK_STORE')
      .useValue(store)
      .compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should return 422 and not persist feedback when AI output remains invalid after retries', async () => {
    // When: a client submits feedback.
    const res = await request(app.getHttpServer())
      .post('/api/feedback')
      .send({ text: 'The download button does not work on Safari.' });

    // Then: the service rejects the invalid AI output.
    expect(res.status).toBe(422);
    expect(res.body).toEqual(
      expect.objectContaining({
        error: 'invalid_ai_output',
        issues: expect.any(Array),
      }),
    );
    expect(res.body.issues.length).toBeGreaterThan(0);

    // And: extraction is attempted twice, with no third attempt.
    expect(extractor.callCount).toBe(2);

    // And: invalid output is not persisted.
    expect(store.list()).toHaveLength(0);

    // And: a subsequent GET returns an empty list.
    const feedbackList = await request(app.getHttpServer()).get('/api/feedback');

    expect(feedbackList.status).toBe(200);
    expect(feedbackList.body).toEqual([]);
  });
});
