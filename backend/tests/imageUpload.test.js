import assert from 'node:assert/strict';
import test from 'node:test';

test('image uploads require bytes matching the declared image type', async () => {
  const previousVercel = process.env.VERCEL;
  process.env.VERCEL = '1';

  try {
    const { hasValidImageSignature, validateUploadedImage } = await import('../middleware/imageUpload.js');
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(hasValidImageSignature(png, 'image/png'), true);
    assert.equal(hasValidImageSignature(Buffer.from('<script>'), 'image/png'), false);

    let forwardedError;
    await validateUploadedImage(
      { file: { buffer: Buffer.from('<script>'), mimetype: 'image/png' } },
      {},
      (error) => { forwardedError = error; },
    );
    assert.equal(forwardedError.code, 'INVALID_IMAGE_CONTENT');
  } finally {
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
  }
});

test('Vercel image uploads report a missing Blob token explicitly', async () => {
  const previousVercel = process.env.VERCEL;
  const previousBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
  process.env.VERCEL = '1';
  delete process.env.BLOB_READ_WRITE_TOKEN;

  try {
    const { persistUploadedImage } = await import('../middleware/imageUpload.js');
    let forwardedError;

    await persistUploadedImage(
      { file: { buffer: Buffer.from('image'), mimetype: 'image/png' } },
      {},
      (error) => { forwardedError = error; },
    );

    assert.equal(forwardedError.code, 'BLOB_STORAGE_NOT_CONFIGURED');
    assert.match(forwardedError.message, /Connect a Vercel Blob store/);
  } finally {
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousBlobToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = previousBlobToken;
  }
});
