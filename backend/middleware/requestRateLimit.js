import { createHash } from 'node:crypto';
import ApiRateLimitBucket from '../models/ApiRateLimitBucket.js';

const incrementBucket = async (key, now, windowMs) => {
  const expiresAt = new Date(now.getTime() + windowMs);
  let bucket = await ApiRateLimitBucket.findOneAndUpdate(
    { key, expiresAt: { $gt: now } },
    { $inc: { count: 1 } },
    { new: true },
  ).select('count expiresAt').lean();
  if (bucket) return bucket;

  bucket = await ApiRateLimitBucket.findOneAndUpdate(
    { key, expiresAt: { $lte: now } },
    { $set: { count: 1, expiresAt } },
    { new: true },
  ).select('count expiresAt').lean();
  if (bucket) return bucket;

  try {
    return await ApiRateLimitBucket.create({ key, count: 1, expiresAt });
  } catch (error) {
    if (error.code !== 11000) throw error;

    bucket = await ApiRateLimitBucket.findOneAndUpdate(
      { key, expiresAt: { $gt: now } },
      { $inc: { count: 1 } },
      { new: true },
    ).select('count expiresAt').lean();
    if (bucket) return bucket;

    bucket = await ApiRateLimitBucket.findOneAndUpdate(
      { key, expiresAt: { $lte: now } },
      { $set: { count: 1, expiresAt } },
      { new: true },
    ).select('count expiresAt').lean();
    if (bucket) return bucket;
    throw error;
  }
};

export const createRequestRateLimit = ({
  keyScope,
  limit,
  windowMs,
  increment = incrementBucket,
}) => {
  if (!keyScope || !Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs < 1) {
    throw new TypeError('A rate-limit scope, positive integer limit, and positive window are required.');
  }

  return async (req, res, next) => {
    try {
      const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
      const key = createHash('sha256').update(`${keyScope}:${clientIp}`).digest('hex');
      const now = new Date();
      const bucket = await increment(key, now, windowMs);
      const remaining = Math.max(0, limit - bucket.count);
      const resetAtSeconds = Math.ceil(new Date(bucket.expiresAt).getTime() / 1000);

      res.set('RateLimit-Limit', String(limit));
      res.set('RateLimit-Remaining', String(remaining));
      res.set('RateLimit-Reset', String(resetAtSeconds));

      if (bucket.count > limit) {
        const retryAfter = Math.max(1, Math.ceil((new Date(bucket.expiresAt).getTime() - now.getTime()) / 1000));
        res.set('Retry-After', String(retryAfter));
        return res.status(429).json({ message: 'Too many requests. Please try again later.' });
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};
