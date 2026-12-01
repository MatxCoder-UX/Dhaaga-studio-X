import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import jwt from 'jsonwebtoken';
import {
  createOrderEmailActionToken,
  verifyOrderEmailActionToken,
} from '../services/orderEmailActionToken.js';

const originalSecret = process.env.JWT_SECRET;

beforeEach(() => {
  process.env.JWT_SECRET = 'test-order-action-secret';
})

afterEach(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test('order action tokens are scoped to one admin, order, and valid next status', () => {
  const token = createOrderEmailActionToken({
    orderId: 'order-123',
    adminId: 'admin-456',
    status: 'confirmed',
  });

  assert.deepEqual(verifyOrderEmailActionToken(token), {
    orderId: 'order-123',
    adminId: 'admin-456',
    status: 'confirmed',
  });
});

test('order action tokens reject invalid or expired claims', () => {
  assert.throws(() => createOrderEmailActionToken({
    orderId: 'order-123',
    adminId: 'admin-456',
    status: 'cancelled',
  }), /valid order/);

  const expiredToken = jwt.sign(
    { orderId: 'order-123', action: 'confirmed', purpose: 'order-email-action' },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      audience: 'order-email-action',
      issuer: 'dhaaga-studio',
      subject: 'admin-456',
      expiresIn: '-1s',
    },
  );
  assert.throws(() => verifyOrderEmailActionToken(expiredToken), { name: 'TokenExpiredError' });
});
