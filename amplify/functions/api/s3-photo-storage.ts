import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PhotoStorage, UploadedPhotoInfo, UploadTarget } from './photo-storage';

const UPLOAD_URL_TTL_SECONDS = 300;
const DOWNLOAD_URL_TTL_SECONDS = 60 * 60;
const NOT_FOUND_NAMES = new Set(['NotFound', 'NoSuchKey', 'NoSuchBucket']);

function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as {
    name?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  const name = typeof candidate.name === 'string' ? candidate.name : '';
  const code = typeof candidate.Code === 'string' ? candidate.Code : '';
  const status = candidate.$metadata?.httpStatusCode;
  return NOT_FOUND_NAMES.has(name) || NOT_FOUND_NAMES.has(code) || status === 404;
}

/**
 * Almacenamiento de fotos de perfil en un bucket S3 privado:
 *  - La subida usa un POST prefirmado con límite de tamaño y Content-Type fijo.
 *  - La lectura usa URLs GET firmadas de corta duración (1 hora).
 *  - El bucket bloquea todo acceso público.
 */
export class S3PhotoStorage implements PhotoStorage {
  private readonly client: S3Client;

  constructor(
    private readonly bucketName: string,
    client: S3Client = new S3Client({}),
  ) {
    this.client = client;
  }

  async createUpload(key: string, contentType: string, maxBytes: number): Promise<UploadTarget> {
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.bucketName,
      Key: key,
      Expires: UPLOAD_URL_TTL_SECONDS,
      Fields: { 'Content-Type': contentType },
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
    });
    return {
      uploadUrl: url,
      fields,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    };
  }

  async inspect(key: string): Promise<UploadedPhotoInfo | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucketName, Key: key }),
      );
      return {
        contentType: result.ContentType ?? '',
        size: typeof result.ContentLength === 'number' ? result.ContentLength : 0,
      };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async getUrl(key: string): Promise<string | null> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucketName, Key: key }));
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucketName, Key: key }), {
      expiresIn: DOWNLOAD_URL_TTL_SECONDS,
    });
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }));
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }
}
