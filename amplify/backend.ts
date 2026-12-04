import { defineBackend } from '@aws-amplify/backend';
import { CfnOutput, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { api } from './functions/api/resource';
import { f1Daily } from './functions/f1-daily/resource';
import { f1Watch } from './functions/f1-watch/resource';
import { footballDaily } from './functions/football-daily/resource';
import { footballLive } from './functions/football-live/resource';

const backend = defineBackend({ footballDaily, footballLive, f1Daily, f1Watch, api });

// ---- Opslag en CloudFront (eigen stack) ----
const stack = backend.createStack('sportdata');

// Data: JSON, RSS en status. Privé; alleen de functies lezen en schrijven.
const data = new s3.Bucket(stack, 'Data', {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
  encryption: s3.BucketEncryption.S3_MANAGED,
  enforceSSL: true,
  removalPolicy: RemovalPolicy.RETAIN,
});

// Afbeeldingen: privé bucket, publiek bereikbaar via CloudFront (Origin Access Control).
const media = new s3.Bucket(stack, 'Media', {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
  encryption: s3.BucketEncryption.S3_MANAGED,
  enforceSSL: true,
  removalPolicy: RemovalPolicy.RETAIN,
});

// Optioneel eigen domein: zet in de Amplify-console de omgevingsvariabelen MEDIA_DOMAIN (bv. media.gpr-sportradio.nl)
// en MEDIA_CERT_ARN (ACM-certificaat in us-east-1) en deploy opnieuw.
const customDomain = process.env.MEDIA_DOMAIN;
const certArn = process.env.MEDIA_CERT_ARN;
const cdn = new cloudfront.Distribution(stack, 'MediaCdn', {
  comment: 'GPR Sportradio sportdata - afbeeldingen',
  defaultBehavior: {
    origin: origins.S3BucketOrigin.withOriginAccessControl(media),
    viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
    allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
    cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
  },
  priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
  ...(customDomain && certArn
    ? { domainNames: [customDomain], certificate: acm.Certificate.fromCertificateArn(stack, 'MediaCert', certArn) }
    : {}),
});
const mediaBaseUrl = customDomain && certArn ? `https://${customDomain}` : `https://${cdn.distributionDomainName}`;

// ---- Rechten en instellingen voor de functies ----
for (const fn of [backend.footballDaily, backend.footballLive, backend.f1Daily, backend.f1Watch]) {
  data.grantReadWrite(fn.resources.lambda);
  media.grantReadWrite(fn.resources.lambda); // lezen: bestaat het al? schrijven: kopie van API-Sports
  fn.addEnvironment('DATA_BUCKET', data.bucketName);
  fn.addEnvironment('MEDIA_BUCKET', media.bucketName);
  fn.addEnvironment('MEDIA_BASE_URL', mediaBaseUrl);
  fn.addEnvironment('QUOTA_RESERVE', '0.2');
}
data.grantRead(backend.api.resources.lambda);
backend.api.addEnvironment('DATA_BUCKET', data.bucketName);

// Publieke URL voor de API (afgeschermd met x-api-key en optioneel IP-allowlist in de functie zelf).
// In dezelfde stack als de functie, zodat er geen kringverwijzing tussen stacks ontstaat.
const apiFn = backend.api.resources.lambda;
const apiUrl = new lambda.FunctionUrl(Stack.of(apiFn), 'ApiFunctionUrl', { function: apiFn, authType: lambda.FunctionUrlAuthType.NONE });

// ---- Uitvoer: zichtbaar in amplify_outputs.json en in CloudFormation ----
backend.addOutput({ custom: { apiUrl: apiUrl.url, mediaBaseUrl, dataBucket: data.bucketName, mediaBucket: media.bucketName } });
new CfnOutput(stack, 'MediaBaseUrl', { value: mediaBaseUrl });
new CfnOutput(Stack.of(apiFn), 'ApiUrl', { value: apiUrl.url });
