import { Module } from '@nestjs/common';
import { FeedbackModule } from './feedback/feedback.module.js';

@Module({
  imports: [FeedbackModule],
})
export class AppModule {}
