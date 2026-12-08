import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const createResponse = () => ({
  headers: {},
  statusCode: 200,
  body: undefined,
  set(name, value) {
    this.headers[name] = value;
    return this;
  },
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('request rate limiter allows requests below the configured limit', async () => {
  let nextCalled = false;
  const middleware = createRequestRateLimit({
    keyScope: 'login',
    limit: 2,
    windowMs: 60_000,
    increment: async () => ({ count: 1, expiresAt: new Date(Date.now() + 60_000) }),
  });

  await middleware({ ip: '192.0.2.1' }, createResponse(), () => { nextCalled = true; });

  assert.equal(nextCalled, true);
});

test('request rate limiter rejects requests over the limit with a retry delay', async () => {
  const response = createResponse();
  let nextCalled = false;
  const middleware = createRequestRateLimit({
    keyScope: 'login',
    limit: 2,
    windowMs: 60_000,
    increment: async () => ({ count: 3, expiresAt: new Date(Date.now() + 60_000) }),
  });

  await middleware({ ip: '192.0.2.1' }, response, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 429);
  assert.ok(Number(response.headers['Retry-After']) > 0);
});
