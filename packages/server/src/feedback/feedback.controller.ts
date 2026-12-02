import {
  SubmitFeedbackInputSchema,
  type AiUnavailableError,
  type BadRequestError,
  type FeedbackRecord,
  type FeedbackStats,
  type InvalidAiOutputError,
  type NotFoundError,
} from '@feedback-intake-service/contracts';
import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { FeedbackService } from './feedback.service.js';

/**
 * HTTP mapping only. Every body is a contracts type, so the dashboard and
 * the server cannot drift.
 *
 *   201 record created
 *   400 invalid_input | text_not_meaningful | not_feedback
 *   422 invalid_ai_output (model broke the contract twice)
 *   502 ai_unavailable (provider down / timed out)
 *   404 not_found
 */
@Controller('api/feedback')
export class FeedbackController {
  private readonly logger = new Logger(FeedbackController.name);

  // Explicit @Inject: the Vitest transform (esbuild) does not emit decorator
  // metadata, so type-based injection would silently get `undefined`.
  constructor(
    @Inject(FeedbackService) private readonly service: FeedbackService,
  ) {}

  @Post()
  async submit(@Body() body: unknown): Promise<FeedbackRecord> {
    const input = SubmitFeedbackInputSchema.safeParse(body);
    if (!input.success) {
      throw new BadRequestException({
        error: 'invalid_input',
        message: 'Body must be { "text": string } with 1-5000 characters.',
        issues: input.error.issues.map((i) => ({
          path: i.path,
          message: i.message,
          code: i.code,
        })),
      } satisfies BadRequestError);
    }

    const outcome = await this.service.submit(input.data.text);
    if (outcome.ok) return outcome.record;

    switch (outcome.reason) {
      case 'text_not_meaningful':
        throw new BadRequestException({
          error: 'text_not_meaningful',
          message: 'Text must contain at least one word of 3+ letters.',
        } satisfies BadRequestError);
      case 'not_feedback':
        throw new BadRequestException({
          error: 'not_feedback',
          message: 'The text was not recognised as product feedback.',
        } satisfies BadRequestError);
      case 'invalid_ai_output':
        this.logger.warn(
          `AI output rejected after retry: ${JSON.stringify(outcome.issues)}`,
        );
        throw new UnprocessableEntityException({
          error: 'invalid_ai_output',
          message:
            'The AI output did not satisfy the FeedbackRecord contract after one retry.',
          issues: outcome.issues,
        } satisfies InvalidAiOutputError);
      case 'ai_unavailable':
        this.logger.error(`AI provider failure: ${outcome.message}`);
        throw new BadGatewayException({
          error: 'ai_unavailable',
          message: 'The AI provider is unavailable. Try again later.',
        } satisfies AiUnavailableError);
    }
  }

  @Get()
  list(): FeedbackRecord[] {
    return this.service.list();
  }

  // Declared before ':id' so "stats" is not captured as an id.
  @Get('stats')
  stats(): FeedbackStats {
    return this.service.stats();
  }

  @Get(':id')
  get(@Param('id') id: string): FeedbackRecord {
    const record = this.service.get(id);
    if (!record) {
      throw new NotFoundException({
        error: 'not_found',
        id,
      } satisfies NotFoundError);
    }
    return record;
  }
}
