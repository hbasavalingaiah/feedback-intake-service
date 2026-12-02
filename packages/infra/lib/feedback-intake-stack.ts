import { fileURLToPath } from 'node:url';
import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
} from 'aws-cdk-lib';
import { HttpApi, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  OriginRequestPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { Code, Function as LambdaFunction, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';

export interface FeedbackIntakeStackProps extends StackProps {
  /** "dev" or "prod". Used in resource names and to choose safer settings for prod. */
  stage: 'dev' | 'prod';
  /** Requests per second (rateLimit) and short-spike allowance (burstLimit) for the API. */
  throttle: { rateLimit: number; burstLimit: number };
  logRetentionDays: 7 | 30;
}

/** Build outputs from the other packages. Run their builds before `npm run synth`. */
const SERVER_DIST = fileURLToPath(new URL('../../server/dist', import.meta.url));

/**
 * Everything the Feedback Intake Service needs in AWS, in one stack.
 *
 *   Browser ──> CloudFront ──┬── /*      ──> S3 bucket (dashboard files)
 *                            └── /api/*  ──> API Gateway ──> Lambda (NestJS)
 *                                                              ├─> DynamoDB (records)
 *                                                              └─> Secrets Manager (AI key)
 *
 * Learning note: I'm new to AWS. I picked the most common "serverless web
 * app" pattern from the CDK docs and wrote down what each piece does and why.
 * The gaps I know about are listed in packages/infra/README.md.
 */
export class FeedbackIntakeStack extends Stack {
  constructor(scope: Construct, id: string, props: FeedbackIntakeStackProps) {
    super(scope, id, props);
    const isProd = props.stage === 'prod';

    // ---------------------------------------------------------------------
    // 1. Storage: DynamoDB table for feedback records.
    //
    // Why not keep the in-memory store? Lambda runs many copies of the server
    // side by side, each with its own memory, so records saved by one copy
    // would be invisible to the others. A shared table fixes that.
    // ---------------------------------------------------------------------
    const table = new Table(this, 'FeedbackTable', {
      partitionKey: { name: 'id', type: AttributeType.STRING },
      // Pay per request: no capacity to plan, and nearly free at low traffic.
      billingMode: BillingMode.PAY_PER_REQUEST,
      // Backups that let you restore the table to any second in the last 35 days.
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: isProd },
      // In prod, keep the data even if the stack is deleted. In dev, clean up.
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    // ---------------------------------------------------------------------
    // 2. Secret: the AI provider key (Groq or OpenAI).
    //
    // CDK creates an empty secret; someone pastes the real key in the AWS
    // console once. The key never appears in this code or in the generated
    // template.
    // ---------------------------------------------------------------------
    const aiKeySecret = new Secret(this, 'AiApiKey', {
      description: `AI provider API key for feedback-intake ${props.stage}`,
    });

    // ---------------------------------------------------------------------
    // 3. Compute: Lambda function running the NestJS server.
    //
    // Lambda runs code only when a request arrives and bills per request,
    // which suits low, bursty traffic like feedback forms.
    // ---------------------------------------------------------------------
    const logGroup = new LogGroup(this, 'ApiLogs', {
      // Without this, Lambda logs are kept forever (and billed forever).
      retention:
        props.logRetentionDays === 30
          ? RetentionDays.ONE_MONTH
          : RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const apiFunction = new LambdaFunction(this, 'ApiFunction', {
      runtime: Runtime.NODEJS_22_X,
      // KNOWN GAP: the server is an HTTP app (`app.listen()` in main.ts).
      // Lambda needs a handler function instead, e.g. `lambda.ts` wrapping
      // Nest with @codegenie/serverless-express. Not written yet; see README.
      handler: 'lambda.handler',
      code: Code.fromAsset(SERVER_DIST),
      memorySize: 512,
      // Above the 15s AI timeout plus one retry, so Lambda doesn't cut a
      // request off before the server can answer.
      timeout: Duration.seconds(35),
      logGroup,
      environment: {
        NODE_ENV: 'production',
        // Always the real model in AWS; the offline fake is for local runs.
        AI_PROVIDER: 'openai',
        OPENAI_BASE_URL: 'https://api.groq.com/openai/v1',
        OPENAI_MODEL: 'openai/gpt-oss-20b',
        AI_REASONING_EFFORT: 'low',
        AI_TIMEOUT_MS: '15000',
        FEEDBACK_TABLE_NAME: table.tableName,
        // The secret's *name*, not its value. KNOWN GAP: the server still
        // reads OPENAI_API_KEY; it would need to fetch this secret at startup.
        AI_API_KEY_SECRET_ARN: aiKeySecret.secretArn,
      },
    });

    // Least privilege: the function may read/write this one table and read
    // this one secret. Nothing else in the AWS account.
    table.grantReadWriteData(apiFunction);
    aiKeySecret.grantRead(apiFunction);

    // ---------------------------------------------------------------------
    // 4. API Gateway (HTTP API): the public HTTPS front door for the Lambda.
    //
    // Throttling protects the AI budget: every POST costs a model call.
    // This is the cheap version of the rate limiting listed in HARDENING.md.
    // ---------------------------------------------------------------------
    const httpApi = new HttpApi(this, 'HttpApi', {
      defaultIntegration: new HttpLambdaIntegration('ApiIntegration', apiFunction),
      // Throttling is set on a stage, so create the default stage ourselves.
      createDefaultStage: false,
    });
    new HttpStage(this, 'DefaultStage', {
      httpApi,
      stageName: '$default',
      autoDeploy: true,
      throttle: props.throttle,
    });

    // ---------------------------------------------------------------------
    // 5. Dashboard hosting: a private S3 bucket behind CloudFront.
    //
    // S3 stores the built dashboard files. CloudFront is the CDN users hit;
    // it reads the bucket through Origin Access Control, so the bucket
    // itself is never public.
    // ---------------------------------------------------------------------
    const siteBucket = new Bucket(this, 'DashboardBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const distribution = new Distribution(this, 'Distribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      // Same idea as the Vite proxy locally: /api goes to the server, so the
      // dashboard and API share one domain and no CORS setup is needed.
      additionalBehaviors: {
        '/api/*': {
          origin: new HttpOrigin(
            // The API URL looks like https://abc123.execute-api.<region>.amazonaws.com
            `${httpApi.apiId}.execute-api.${this.region}.${this.urlSuffix}`,
          ),
          viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: AllowedMethods.ALLOW_ALL,
          // API responses change on every submit, so never cache them.
          cachePolicy: CachePolicy.CACHING_DISABLED,
          originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });

    // KNOWN GAP: nothing uploads the dashboard build to the bucket yet.
    // `s3-deployment.BucketDeployment` would copy packages/web/dist on deploy.

    // ---------------------------------------------------------------------
    // Outputs: values printed after a deploy, for humans and scripts.
    // ---------------------------------------------------------------------
    new CfnOutput(this, 'DashboardUrl', {
      value: `https://${distribution.distributionDomainName}`,
    });
    new CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'AiKeySecretName', {
      value: aiKeySecret.secretName,
      description: 'Paste the AI provider key into this secret after the first deploy',
    });
  }
}
