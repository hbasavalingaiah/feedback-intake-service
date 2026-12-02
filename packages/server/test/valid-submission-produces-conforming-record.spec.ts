/**
 * Scenario: Valid submission produces a conforming record
 *
 *   Given the AI extractor returns a well-formed result
 *   When  a client POSTs feedback text to /api/feedback
 *   Then  the service responds 201 with a FeedbackRecord
 *   And   the record conforms to the FeedbackRecord Zod schema
 *   And   the record is retrievable via GET /api/feedback/{id}
 */
import 'reflect-metadata';
import { FeedbackRecordSchema } from '@feedback-intake-service/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AI_EXTRACTOR, type AiExtractor } from '../src/ai/extractor.interface.js';
import { AppModule } from '../src/app.module.js';

class WellFormedExtractor implements AiExtractor {
  public callCount = 0;

  async extract(): Promise<unknown> {
    this.callCount += 1;
    return {
      isFeedback: true,
      category: 'bug',
      sentiment: 'negative',
      severity: 'high',
      summary: 'Export button does nothing on Safari',
      suggestedAction: 'Reproduce on Safari and check the export click handler.',
    };
  }
}

describe('Scenario: Valid submission produces a conforming record', () => {
  let app: INestApplication;
  const extractor = new WellFormedExtractor();

  beforeAll(async () => {
    process.env.OPENAI_API_KEY ??= 'test-key-not-used';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_EXTRACTOR)
      .useValue(extractor)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('responds 201 with a FeedbackRecord that conforms to the schema and is retrievable via GET /api/feedback/{id}', async () => {
    const text = 'The export button does nothing on Safari.';
    const res = await request(app.getHttpServer())
      .post('/api/feedback')
      .send({ text });

    // Then the service responds 201 with a FeedbackRecord
    expect(res.status).toBe(201);

    // And the record conforms to the FeedbackRecord Zod schema
    const record = FeedbackRecordSchema.parse(res.body);

    // Envelope fields come from the server, not the model
    expect(record.rawText).toBe(text);
    expect(record.status).toBe('new');
    expect(record.id).toMatch(/^fb_/);
    expect(res.body).not.toHaveProperty('isFeedback');
    expect(extractor.callCount).toBe(1);

    // And the record is retrievable via GET /api/feedback/{id}
    const getRes = await request(app.getHttpServer()).get(
      `/api/feedback/${record.id}`,
    );
    expect(getRes.status).toBe(200);
    expect(getRes.body).toEqual(res.body);
  });
});
