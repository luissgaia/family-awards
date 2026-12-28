import type { APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { createApp, type App } from './app';
import { DynamoRepository } from './dynamo-repository';
import { S3PhotoStorage } from './s3-photo-storage';

let cachedApp: App | null = null;

function getApp(): App {
  if (cachedApp) return cachedApp;
  const tableName = process.env.TABLE_NAME;
  if (!tableName) {
    throw new Error('TABLE_NAME is not configured');
  }
  const photoBucketName = process.env.PHOTO_BUCKET_NAME;
  cachedApp = createApp({
    repo: new DynamoRepository(tableName),
    photoStorage: photoBucketName ? new S3PhotoStorage(photoBucketName) : undefined,
    secrets: {
      adminPassword: process.env.ADMIN_PASSWORD ?? '',
      linkSecret: process.env.LINK_SECRET ?? '',
      sessionSecret: process.env.SESSION_SECRET ?? '',
    },
    clock: () => new Date(),
  });
  return cachedApp;
}

export const handler: APIGatewayProxyHandlerV2 = async (event): Promise<APIGatewayProxyResultV2> => {
  const startedAt = Date.now();
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath || '/';
  const requestId = event.requestContext?.requestId;

  try {
    const body = event.body
      ? event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body
      : undefined;
    const response = await getApp().handle({
      method,
      path,
      headers: event.headers,
      body,
    });
    console.log(
      JSON.stringify({
        level: 'info',
        requestId,
        method,
        path,
        statusCode: response.statusCode,
        durationMs: Date.now() - startedAt,
      }),
    );
    return {
      statusCode: response.statusCode,
      headers: response.headers,
      body: response.body,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        requestId,
        method,
        path,
        message: error instanceof Error ? error.message : 'unknown error',
        durationMs: Date.now() - startedAt,
      }),
    );
    return {
      statusCode: 500,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'access-control-allow-origin': '*',
      },
      body: JSON.stringify({
        error: { code: 'INTERNAL_ERROR', message: 'Algo salió mal. Inténtalo de nuevo en unos minutos.' },
      }),
    };
  }
};
