import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSafepayCheckoutSession,
  getSafepayCheckoutErrorMessage,
  getSafepayPublicConfig,
  toSafepayMinorUnits,
  verifySafepayWebhookSignature,
} from '../services/safepayService.js';

test('converts PKR order totals to Safepay minor units', () => {
  assert.equal(toSafepayMinorUnits(1250), 125000);
  assert.equal(toSafepayMinorUnits(12.34), 1234);
});

test('rejects invalid Safepay checkout totals', () => {
  assert.throws(() => toSafepayMinorUnits(0), /positive, valid order total/);
  assert.throws(() => toSafepayMinorUnits(Number.NaN), /positive, valid order total/);
  assert.throws(() => toSafepayMinorUnits(Number.MAX_VALUE), /too large for Safepay/);
});

test('explains Safepay credential and invalid-request failures without exposing provider details', () => {
  assert.match(
    getSafepayCheckoutErrorMessage({ type: 'SafepayAuthenticationError', status: 401 }),
    /API key and secret match the selected environment/,
  );
  assert.match(
    getSafepayCheckoutErrorMessage({ type: 'SafepayInvalidRequestError', status: 400 }),
    /merchant account supports PKR card payments/,
  );
  assert.doesNotMatch(
    getSafepayCheckoutErrorMessage({ message: 'provider response with secret details' }),
    /provider response|secret details/,
  );
});

test('exposes Safepay readiness without exposing credentials', () => {
  const previous = {
    apiKey: process.env.SAFEPAY_API_KEY,
    secretKey: process.env.SAFEPAY_SECRET_KEY,
    webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET,
    environment: process.env.SAFEPAY_ENV,
    enabled: process.env.SAFEPAY_ENABLED,
  };
  try {
    process.env.SAFEPAY_API_KEY = 'sec_test_public';
    process.env.SAFEPAY_SECRET_KEY = 'secret_test_private';
    process.env.SAFEPAY_WEBHOOK_SECRET = 'webhook_test_secret';
    process.env.SAFEPAY_ENV = 'sandbox';
    process.env.SAFEPAY_ENABLED = 'true';
    assert.deepEqual(getSafepayPublicConfig(), {
      enabled: true,
      environment: 'sandbox',
      currency: 'PKR',
    });
    process.env.SAFEPAY_ENABLED = 'false';
    assert.deepEqual(getSafepayPublicConfig(), {
      enabled: false,
      environment: 'sandbox',
      currency: 'PKR',
    });
    process.env.SAFEPAY_ENABLED = 'true';
    process.env.SAFEPAY_WEBHOOK_SECRET = '';
    assert.deepEqual(getSafepayPublicConfig(), {
      enabled: false,
      environment: 'sandbox',
      currency: 'PKR',
    });
  } finally {
    if (previous.apiKey === undefined) delete process.env.SAFEPAY_API_KEY;
    else process.env.SAFEPAY_API_KEY = previous.apiKey;
    if (previous.secretKey === undefined) delete process.env.SAFEPAY_SECRET_KEY;
    else process.env.SAFEPAY_SECRET_KEY = previous.secretKey;
    if (previous.webhookSecret === undefined) delete process.env.SAFEPAY_WEBHOOK_SECRET;
    else process.env.SAFEPAY_WEBHOOK_SECRET = previous.webhookSecret;
    if (previous.environment === undefined) delete process.env.SAFEPAY_ENV;
    else process.env.SAFEPAY_ENV = previous.environment;
    if (previous.enabled === undefined) delete process.env.SAFEPAY_ENABLED;
    else process.env.SAFEPAY_ENABLED = previous.enabled;
  }
});

test('creates a guest hosted checkout for the server-calculated PKR total', async () => {
  const previous = {
    apiKey: process.env.SAFEPAY_API_KEY,
    secretKey: process.env.SAFEPAY_SECRET_KEY,
    webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET,
    environment: process.env.SAFEPAY_ENV,
    clientUrl: process.env.CLIENT_URL,
    enabled: process.env.SAFEPAY_ENABLED,
  };
  process.env.SAFEPAY_API_KEY = 'sec_test_public';
  process.env.SAFEPAY_SECRET_KEY = 'secret_test_private';
  process.env.SAFEPAY_WEBHOOK_SECRET = 'webhook_test_secret';
  process.env.SAFEPAY_ENV = 'sandbox';
  process.env.SAFEPAY_ENABLED = 'true';
  process.env.CLIENT_URL = 'https://store.example';
  let sessionParams;
  let checkoutParams;
  const safepay = {
    payments: {
      session: {
        setup: async (params) => {
          sessionParams = params;
          return { data: { tracker: { token: 'track_test_123' } } };
        },
      },
    },
    client: {
      passport: {
        create: async () => ({ data: 'test-passport-token' }),
      },
    },
    checkout: {
      createCheckoutUrl: (params) => {
        checkoutParams = params;
        return 'https://sandbox.api.getsafepay.com/embedded/?tracker=track_test_123';
      },
    },
  };
  try {
    const session = await createSafepayCheckoutSession({
      order: {
        _id: { toString: () => '507f1f77bcf86cd799439011' },
        orderNumber: 'DS-TEST-ORDER',
        currency: 'PKR',
        total: 8249.5,
      },
      client: safepay,
    });
    assert.deepEqual(session, {
      trackerId: 'track_test_123',
      checkoutUrl: 'https://sandbox.api.getsafepay.com/embedded/?tracker=track_test_123',
    });
    assert.equal(sessionParams.intent, 'CYBERSOURCE');
    assert.equal(sessionParams.mode, 'payment');
    assert.equal(sessionParams.entry_mode, 'raw');
    assert.equal(sessionParams.currency, 'PKR');
    assert.equal(sessionParams.amount, 824950);
    assert.deepEqual(sessionParams.metadata, {
      order_id: '507f1f77bcf86cd799439011',
      source: 'dhaaga-studio',
    });
    assert.equal(checkoutParams.source, 'hosted');
    assert.equal(checkoutParams.env, 'sandbox');
    assert.equal(checkoutParams.redirect_url, 'https://store.example/order-confirmation/DS-TEST-ORDER?payment=return');
    assert.equal(checkoutParams.cancel_url, 'https://store.example/order-confirmation/DS-TEST-ORDER?payment=cancelled&tracker=track_test_123');
  } finally {
    if (previous.apiKey === undefined) delete process.env.SAFEPAY_API_KEY;
    else process.env.SAFEPAY_API_KEY = previous.apiKey;
    if (previous.secretKey === undefined) delete process.env.SAFEPAY_SECRET_KEY;
    else process.env.SAFEPAY_SECRET_KEY = previous.secretKey;
    if (previous.webhookSecret === undefined) delete process.env.SAFEPAY_WEBHOOK_SECRET;
    else process.env.SAFEPAY_WEBHOOK_SECRET = previous.webhookSecret;
    if (previous.environment === undefined) delete process.env.SAFEPAY_ENV;
    else process.env.SAFEPAY_ENV = previous.environment;
    if (previous.clientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = previous.clientUrl;
    if (previous.enabled === undefined) delete process.env.SAFEPAY_ENABLED;
    else process.env.SAFEPAY_ENABLED = previous.enabled;
  }
});

test('verifies Safepay webhook signatures and rejects modified payloads', async () => {
  const { createHmac } = await import('node:crypto');
  const payload = Buffer.from('{"type":"payment.succeeded"}');
  const secret = 'test-webhook-secret';
  const signature = createHmac('sha512', secret).update(payload).digest('hex');
  assert.equal(verifySafepayWebhookSignature(payload, signature, secret), true);
  assert.equal(verifySafepayWebhookSignature(Buffer.from('{"type":"payment.failed"}'), signature, secret), false);
  assert.equal(verifySafepayWebhookSignature(payload, 'invalid', secret), false);
});
