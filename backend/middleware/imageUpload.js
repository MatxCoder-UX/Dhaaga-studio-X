import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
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

export const hasValidImageSignature = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer)) return false;
  if (mimetype === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimetype === 'image/webp') {
    return buffer.length >= 12
      && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  if (mimetype === 'image/avif') {
    return buffer.length >= 12
      && buffer.toString('ascii', 4, 8) === 'ftyp'
      && ['avif', 'avis'].includes(buffer.toString('ascii', 8, 12));
  }
  return false;
};

const readImageHeader = async (file) => {
  if (Buffer.isBuffer(file.buffer)) return file.buffer.subarray(0, 16);
  if (!file.path) return Buffer.alloc(0);

  const fileHandle = await open(file.path, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await fileHandle.read(header, 0, header.length, 0);
    return header.subarray(0, bytesRead);
  } finally {
    await fileHandle.close();
  }
};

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

export const validateUploadedImage = async (req, _res, next) => {
  if (!req.file) return next();

  try {
    const header = await readImageHeader(req.file);
    if (!hasValidImageSignature(header, req.file.mimetype)) {
      if (req.file.path) await unlink(req.file.path);
      const error = new Error('The uploaded file content does not match its image type.');
      error.code = 'INVALID_IMAGE_CONTENT';
      return next(error);
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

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
      contentType: req.file.mimetype,
    });
    req.file.url = blob.url;
    return next();
  } catch (error) {
    return next(error);
  }
};
