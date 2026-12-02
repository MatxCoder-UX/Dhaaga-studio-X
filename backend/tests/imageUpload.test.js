import assert from 'node:assert/strict';
import test from 'node:test';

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
