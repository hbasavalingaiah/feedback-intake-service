/**
 * CDK entry point. `npm run synth` runs this file and turns the stacks into
 * CloudFormation templates under `cdk.out/`. Nothing is deployed.
 *
 * One stack class, created once per environment. The environments differ
 * only in a few settings, which is the basis for promotion: the same code
 * goes to dev first, then to prod.
 */
import { App } from 'aws-cdk-lib';
import { FeedbackIntakeStack } from '../lib/feedback-intake-stack.js';

const app = new App();

new FeedbackIntakeStack(app, 'FeedbackIntake-dev', {
  stage: 'dev',
  // Lower limits in dev: it's for testing, and every request costs a model call.
  throttle: { rateLimit: 5, burstLimit: 10 },
  logRetentionDays: 7,
});

new FeedbackIntakeStack(app, 'FeedbackIntake-prod', {
  stage: 'prod',
  throttle: { rateLimit: 20, burstLimit: 40 },
  logRetentionDays: 30,
});
