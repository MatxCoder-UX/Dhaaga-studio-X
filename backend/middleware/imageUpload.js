import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { put } from '@vercel/blob';
import multer from 'multer';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
export const uploadDirectory = path.resolve(currentDirectory, '../uploads');
const isVercel = Boolean(process.env.VERCEL);
const maxFileSize = isVercel ? 4 * 1024 * 1024 : 8 * 1024 * 1024;
if (!isVercel) mkdirSync(uploadDirectory, { recursive: true });

const acceptedTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/avif', '.avif'],
]);

const diskStorage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDirectory),
  filename: (_req, file, callback) => callback(null, `${randomUUID()}${acceptedTypes.get(file.mimetype)}`),
});

export const uploadImage = multer({
  storage: isVercel ? multer.memoryStorage() : diskStorage,
  limits: { fileSize: maxFileSize, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!acceptedTypes.has(file.mimetype)) {
      const error = new Error('Choose a JPG, PNG, WebP, or AVIF image.');
      error.code = 'INVALID_IMAGE_TYPE';
      callback(error);
      return;
    }
    callback(null, true);
  },
});

export const persistUploadedImage = async (req, _res, next) => {
  if (!isVercel || !req.file) return next();
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    const error = new Error('Image storage is not configured. Connect a Vercel Blob store to this project.');
    error.code = 'BLOB_STORAGE_NOT_CONFIGURED';
    return next(error);
  }

  try {
    const blob = await put(`uploads/${randomUUID()}${acceptedTypes.get(req.file.mimetype)}`, req.file.buffer, {
      access: 'public',
    });
    req.file.url = blob.url;
    return next();
  } catch (error) {
    return next(error);
  }
};
