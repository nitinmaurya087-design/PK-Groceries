import assert from 'node:assert/strict';
import test from 'node:test';
import { validateImageBuffer } from './storage.service';

test('validateImageBuffer accepts valid PNG/JPEG magic bytes and rejects mismatched or oversized payloads', () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(validateImageBuffer('image/png', pngHeader), 'png');

  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(validateImageBuffer('image/jpeg', jpegHeader), 'jpg');

  assert.throws(() => validateImageBuffer('image/svg+xml', Buffer.from('<svg/>')), /supported/);
  assert.throws(() => validateImageBuffer('image/png', Buffer.from('not-a-png')), /match/);
  assert.throws(
    () => validateImageBuffer('image/png', Buffer.alloc(2 * 1024 * 1024 + 1)),
    /at most 2 MB/,
  );
});

import { StorageService, buildS3SignedHeaders } from './storage.service';

test('StorageService S3 adapter signs requests, handles public/private visibility, retrieval, and failure', async () => {
  const prevProvider = process.env.STORAGE_PROVIDER;
  const prevBucket = process.env.STORAGE_S3_BUCKET;
  const prevEndpoint = process.env.STORAGE_S3_ENDPOINT;
  const prevKey = process.env.STORAGE_S3_ACCESS_KEY_ID;
  const prevSecret = process.env.STORAGE_S3_SECRET_ACCESS_KEY;
  const prevPublicUrl = process.env.STORAGE_S3_PUBLIC_BASE_URL;
  const prevFetch = globalThis.fetch;

  const storage = new StorageService();
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);

  try {
    process.env.STORAGE_PROVIDER = 's3';
    delete process.env.STORAGE_S3_BUCKET;
    await assert.rejects(
      () =>
        storage.saveProductImage({
          mimeType: 'image/png',
          base64Data: pngHeader.toString('base64'),
        }),
      /not configured/,
    );

    process.env.STORAGE_S3_BUCKET = 'pk-groceries-media';
    process.env.STORAGE_S3_ENDPOINT = 'https://s3.example.com';
    process.env.STORAGE_S3_ACCESS_KEY_ID = 'AKIA_TEST_KEY';
    process.env.STORAGE_S3_SECRET_ACCESS_KEY = 'SECRET_TEST_KEY';
    delete process.env.STORAGE_S3_PUBLIC_BASE_URL;

    const calls: Array<{ method: string; url: string; auth: string }> = [];
    globalThis.fetch = (async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({
        method: init?.method ?? 'GET',
        url: String(url),
        auth: headers.Authorization ?? '',
      });
      if (init?.method === 'GET') {
        return new Response(pngHeader, { status: 200 });
      }
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    const uploaded = await storage.saveProductImage({
      mimeType: 'image/png',
      base64Data: pngHeader.toString('base64'),
    });
    assert.ok(uploaded.storageKey.startsWith('products/'));
    assert.ok(uploaded.url.startsWith('/api/v1/uploads/products/'));
    assert.ok(calls[0]?.auth.startsWith('AWS4-HMAC-SHA256 Credential=AKIA_TEST_KEY/'));

    const priv = await storage.saveProductImage({
      mimeType: 'image/png',
      base64Data: pngHeader.toString('base64'),
      visibility: 'private',
    });
    assert.ok(priv.storageKey.startsWith('private/'));
    assert.equal(priv.url, '');

    const fileName = uploaded.storageKey.replace('products/', '');
    const fetched = await storage.readProductImage(fileName);
    assert.equal(fetched.mimeType, 'image/png');
    assert.deepEqual(fetched.buffer, pngHeader);

    await storage.deleteProductImage(uploaded.storageKey);
    assert.equal(calls.at(-1)?.method, 'DELETE');

    // Upload failure returns ServiceUnavailableException without leaking secrets
    globalThis.fetch = (async () => new Response('Forbidden', { status: 403 })) as typeof fetch;
    await assert.rejects(
      () =>
        storage.saveProductImage({
          mimeType: 'image/png',
          base64Data: pngHeader.toString('base64'),
        }),
      /Object storage upload failed/,
    );

    // Deterministic SigV4 header structure check
    const signed = buildS3SignedHeaders({
      method: 'PUT',
      url: 'https://s3.example.com/bucket/key.png',
      region: 'us-east-1',
      accessKeyId: 'AKIA',
      secretAccessKey: 'SECRET',
      payload: 'abc',
      now: new Date('2026-12-06T00:00:00Z'),
    });
    assert.ok(signed.Authorization.includes('SignedHeaders=host;x-amz-content-sha256;x-amz-date'));
  } finally {
    globalThis.fetch = prevFetch;
    if (prevProvider === undefined) delete process.env.STORAGE_PROVIDER;
    else process.env.STORAGE_PROVIDER = prevProvider;
    if (prevBucket === undefined) delete process.env.STORAGE_S3_BUCKET;
    else process.env.STORAGE_S3_BUCKET = prevBucket;
    if (prevEndpoint === undefined) delete process.env.STORAGE_S3_ENDPOINT;
    else process.env.STORAGE_S3_ENDPOINT = prevEndpoint;
    if (prevKey === undefined) delete process.env.STORAGE_S3_ACCESS_KEY_ID;
    else process.env.STORAGE_S3_ACCESS_KEY_ID = prevKey;
    if (prevSecret === undefined) delete process.env.STORAGE_S3_SECRET_ACCESS_KEY;
    else process.env.STORAGE_S3_SECRET_ACCESS_KEY = prevSecret;
    if (prevPublicUrl === undefined) delete process.env.STORAGE_S3_PUBLIC_BASE_URL;
    else process.env.STORAGE_S3_PUBLIC_BASE_URL = prevPublicUrl;
  }
});
