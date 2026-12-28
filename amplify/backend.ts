import { defineBackend } from '@aws-amplify/backend';
import { HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import type { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { BlockPublicAccess, Bucket, BucketEncryption, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { apiFunction } from './functions/api/resource';

/**
 * Backend de Family Awards 2026 (AWS Amplify Gen 2):
 *  - DynamoDB (una tabla, pago por solicitud) para respuestas, notificaciones y fotos.
 *  - S3 privado para las fotos de perfil (subida directa con URL prefirmada).
 *  - Lambda (Node 22) con la API HTTP.
 *  - API Gateway HTTP API (endpoint público) que invoca la Lambda.
 *
 * Los secretos ADMIN_PASSWORD, LINK_SECRET y SESSION_SECRET se configuran en
 * Amplify Hosting > Secrets (o con `npx ampx sandbox secret set`).
 */
const backend = defineBackend({
  apiFunction,
});

// La tabla, el bucket y la API viven en el mismo nested stack que la Lambda.
// Si se crean en otro stack, CloudFormation detecta una dependencia circular
// (API → Lambda y Lambda → tabla/permisos).
const apiStack = backend.apiFunction.stack;
// `defineFunction` crea internamente un NodejsFunction; el tipo público lo expone como IFunction.
const apiLambda = backend.apiFunction.resources.lambda as NodejsFunction;

const table = new Table(apiStack, 'FamilyAwardsTable', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
});

table.grantReadWriteData(apiLambda);
apiLambda.addEnvironment('TABLE_NAME', table.tableName);

// Bucket privado para fotos de perfil. El navegador sube con POST prefirmado
// (tipo y tamaño fijos) y la app las muestra con URLs GET firmadas temporales.
const photoBucket = new Bucket(apiStack, 'FamilyProfilePhotosBucket', {
  blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
  encryption: BucketEncryption.S3_MANAGED,
  enforceSSL: true,
  cors: [
    {
      allowedMethods: [HttpMethods.POST],
      allowedOrigins: ['*'],
      allowedHeaders: ['*'],
      maxAge: 3000,
    },
  ],
});
photoBucket.grantPut(apiLambda, 'profile-photos/*');
photoBucket.grantRead(apiLambda, 'profile-photos/*');
photoBucket.grantDelete(apiLambda, 'profile-photos/*');
apiLambda.addEnvironment('PHOTO_BUCKET_NAME', photoBucket.bucketName);

const httpApi = new HttpApi(apiStack, 'FamilyAwardsHttpApi', {
  apiName: 'family-awards-api',
  description: 'API de votaciones y administración de Family Awards 2026',
});

const integration = new HttpLambdaIntegration('FamilyAwardsLambdaIntegration', apiLambda);

httpApi.addRoutes({
  path: '/{proxy+}',
  methods: [HttpMethod.ANY],
  integration,
});

backend.addOutput({
  custom: {
    apiUrl: httpApi.apiEndpoint,
  },
});
