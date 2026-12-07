import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export function validateImageBuffer(mimeType: string, buffer: Buffer): string {
  const ext = ALLOWED_MIME[mimeType];
  if (!ext) {
    throw new BadRequestException('Only PNG, JPEG, and WEBP images are supported.');
  }
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new BadRequestException('Image must be non-empty and at most 2 MB.');
  }
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpeg) || (ext === 'webp' && !isWebp)) {
    throw new BadRequestException('File contents do not match the declared image type.');
  }
  return ext;
}

type S3Config = {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string | null;
};

function getS3Config(): S3Config {
  const bucket = process.env.STORAGE_S3_BUCKET?.trim();
  const endpoint = process.env.STORAGE_S3_ENDPOINT?.trim().replace(/\/+$/, '');
  const accessKeyId = process.env.STORAGE_S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_S3_SECRET_ACCESS_KEY?.trim();
  const region = process.env.STORAGE_S3_REGION?.trim() || 'us-east-1';
  const publicBaseUrl = process.env.STORAGE_S3_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || null;

  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    throw new ServiceUnavailableException(
      'S3 object storage credentials (STORAGE_S3_BUCKET, STORAGE_S3_ENDPOINT, STORAGE_S3_ACCESS_KEY_ID, STORAGE_S3_SECRET_ACCESS_KEY) are not configured.',
    );
  }
  return { bucket, endpoint, region, accessKeyId, secretAccessKey, publicBaseUrl };
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

export function buildS3SignedHeaders(input: {
  method: 'PUT' | 'GET' | 'DELETE';
  url: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  payload: Buffer | string;
  contentType?: string;
  now?: Date;
}): Record<string, string> {
  const parsed = new URL(input.url);
  const date = input.now ?? new Date();
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(input.payload);

  const canonicalHeadersList: Array<[string, string]> = [
    ['host', parsed.host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  if (input.contentType) {
    canonicalHeadersList.push(['content-type', input.contentType]);
  }
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(';');
  const canonicalRequest = [
    input.method,
    parsed.pathname,
    parsed.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${input.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${input.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, input.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    ...(input.contentType ? { 'Content-Type': input.contentType } : {}),
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

@Injectable()
export class StorageService {
  private readonly uploadDir = resolve(process.cwd(), 'uploads', 'products');
  private readonly privateDir = resolve(process.cwd(), 'uploads', 'private');

  private isS3(): boolean {
    return (process.env.STORAGE_PROVIDER ?? 'local').trim().toLowerCase() === 's3';
  }

  async saveProductImage(input: {
    mimeType: string;
    base64Data: string;
    visibility?: 'public' | 'private';
  }): Promise<{ url: string; storageKey: string }> {
    const cleanBase64 = input.base64Data.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const ext = validateImageBuffer(input.mimeType, buffer);
    const fileName = `${randomUUID()}.${ext}`;
    const visibility = input.visibility ?? 'public';

    if (this.isS3()) {
      const cfg = getS3Config();
      const objectKey = visibility === 'private' ? `private/${fileName}` : `products/${fileName}`;
      const objectUrl = `${cfg.endpoint}/${cfg.bucket}/${objectKey}`;
      const headers = buildS3SignedHeaders({
        method: 'PUT',
        url: objectUrl,
        region: cfg.region,
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
        payload: buffer,
        contentType: input.mimeType,
      });
      const res = await fetch(objectUrl, {
        method: 'PUT',
        headers,
        body: new Uint8Array(buffer),
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      if (!res || !res.ok) {
        throw new ServiceUnavailableException('Object storage upload failed.');
      }
      const url =
        visibility === 'private'
          ? ''
          : cfg.publicBaseUrl
            ? `${cfg.publicBaseUrl}/${objectKey}`
            : `/api/v1/uploads/products/${fileName}`;
      return { url, storageKey: objectKey };
    }

    const targetDir = visibility === 'private' ? this.privateDir : this.uploadDir;
    await mkdir(targetDir, { recursive: true });
    await writeFile(join(targetDir, fileName), buffer);

    return {
      url: visibility === 'private' ? '' : `/api/v1/uploads/products/${fileName}`,
      storageKey: visibility === 'private' ? `private/${fileName}` : fileName,
    };
  }

  async readProductImage(fileName: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const safeName = basename(fileName);
    if (!/^[0-9a-f-]+\.(png|jpg|webp)$/i.test(safeName)) {
      throw new NotFoundException('Image not found.');
    }
    const ext = safeName.split('.').pop()?.toLowerCase();
    const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    if (this.isS3()) {
      const cfg = getS3Config();
      const objectUrl = `${cfg.endpoint}/${cfg.bucket}/products/${safeName}`;
      const headers = buildS3SignedHeaders({
        method: 'GET',
        url: objectUrl,
        region: cfg.region,
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
        payload: '',
      });
      const res = await fetch(objectUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      if (!res || !res.ok) {
        throw new NotFoundException('Image not found.');
      }
      return { buffer: Buffer.from(await res.arrayBuffer()), mimeType };
    }

    try {
      const buffer = await readFile(join(this.uploadDir, safeName));
      return { buffer, mimeType };
    } catch {
      throw new NotFoundException('Image not found.');
    }
  }

  async deleteProductImage(storageKey: string | null) {
    if (!storageKey) return;
    if (this.isS3()) {
      const cfg = getS3Config();
      const normalizedKey = storageKey.includes('/') ? storageKey : `products/${storageKey}`;
      const objectUrl = `${cfg.endpoint}/${cfg.bucket}/${normalizedKey}`;
      const headers = buildS3SignedHeaders({
        method: 'DELETE',
        url: objectUrl,
        region: cfg.region,
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
        payload: '',
      });
      await fetch(objectUrl, {
        method: 'DELETE',
        headers,
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      return;
    }

    const safeName = basename(storageKey);
    if (!/^[0-9a-f-]+\.(png|jpg|webp)$/i.test(safeName)) return;
    const dir = storageKey.startsWith('private/') ? this.privateDir : this.uploadDir;
    try {
      await unlink(join(dir, safeName));
    } catch {
      // ignore already-removed local file
    }
  }
}
