import { createHmac, timingSafeEqual } from 'node:crypto';
import Safepay from '@sfpy/node-core';

const getEnvironment = () => (process.env.SAFEPAY_ENV || 'sandbox').trim().toLowerCase();

const isSupportedEnvironment = (environment) => (
  environment === 'sandbox' || environment === 'production'
);

export const getSafepayPublicConfig = () => {
  const environment = getEnvironment();
  const enabled = process.env.SAFEPAY_ENABLED?.trim().toLowerCase() !== 'false';
  const credentialsPresent = Boolean(
    process.env.SAFEPAY_API_KEY?.trim()
    && process.env.SAFEPAY_SECRET_KEY?.trim()
    && process.env.SAFEPAY_WEBHOOK_SECRET?.trim(),
  );
  return {
    enabled: enabled && credentialsPresent && isSupportedEnvironment(environment),
    environment: isSupportedEnvironment(environment) ? environment : 'unavailable',
    currency: 'PKR',
  };
};

export const isSafepayConfigured = () => getSafepayPublicConfig().enabled;

export const getSafepayCheckoutErrorMessage = (error) => {
  if (error?.code === 'SAFEPAY_NOT_CONFIGURED') {
    return 'Safepay card checkout is not configured. Choose another payment method or contact the store.';
  }
  if (error?.type === 'SafepayAuthenticationError' || error?.status === 401) {
    return 'Safepay could not authenticate this checkout. Verify that the API key and secret match the selected environment.';
  }
  if (error?.type === 'SafepayInvalidRequestError' || error?.status === 400) {
    return 'Safepay rejected this checkout request. Verify the merchant account supports PKR card payments.';
  }
  return 'Safepay could not start card checkout. Please try again or choose another payment method.';
};

export const getSafepayClient = () => {
  const secretKey = process.env.SAFEPAY_SECRET_KEY?.trim();
  const environment = getEnvironment();
  if (!secretKey || !isSupportedEnvironment(environment)) {
    const error = new Error('Safepay is not configured on the server.');
    error.code = 'SAFEPAY_NOT_CONFIGURED';
    throw error;
  }
  const host = environment === 'production'
    ? 'https://api.getsafepay.com'
    : 'https://sandbox.api.getsafepay.com';
  return Safepay(secretKey, { authType: 'secret', host, timeout: 15000 });
};

export const toSafepayMinorUnits = (amount) => {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Safepay checkout requires a positive, valid order total.');
  }
  const minorUnits = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(minorUnits)) {
    throw new Error('The order total is too large for Safepay checkout.');
  }
  return minorUnits;
};

export const createSafepayCheckoutSession = async ({ order, client = getSafepayClient() }) => {
  if (!isSafepayConfigured()) {
    const error = new Error('Safepay card payments are not configured yet.');
    error.code = 'SAFEPAY_NOT_CONFIGURED';
    throw error;
  }
  if (String(order.currency || '').toUpperCase() !== 'PKR') {
    throw new Error('Safepay checkout is configured for PKR orders only.');
  }

  const safepay = client;
  const apiKey = process.env.SAFEPAY_API_KEY.trim();
  const environment = getEnvironment();
  const sessionResponse = await safepay.payments.session.setup({
    merchant_api_key: apiKey,
    intent: 'CYBERSOURCE',
    mode: 'payment',
    entry_mode: 'raw',
    currency: 'PKR',
    amount: toSafepayMinorUnits(order.total),
    metadata: {
      order_id: order._id.toString(),
      source: 'dhaaga-studio',
    },
    include_fees: false,
  });
  const tracker = sessionResponse?.data?.tracker;
  if (typeof tracker?.token !== 'string' || !tracker.token.startsWith('track_')) {
    throw new Error('Safepay did not return a valid payment tracker.');
  }

  const passportResponse = await safepay.client.passport.create();
  const passportToken = passportResponse?.data;
  if (typeof passportToken !== 'string' || !passportToken) {
    throw new Error('Safepay did not return a checkout authentication token.');
  }

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  const orderPath = `/order-confirmation/${encodeURIComponent(order.orderNumber)}`;
  const cancelUrl = new URL(orderPath, clientUrl);
  cancelUrl.searchParams.set('payment', 'cancelled');
  cancelUrl.searchParams.set('tracker', tracker.token);
  const checkoutUrl = safepay.checkout.createCheckoutUrl({
    env: environment,
    tbt: passportToken,
    tracker: tracker.token,
    source: 'hosted',
    order_id: order.orderNumber,
    redirect_url: `${clientUrl}${orderPath}?payment=return`,
    cancel_url: cancelUrl.toString(),
  });
  if (typeof checkoutUrl !== 'string' || !checkoutUrl.startsWith('https://')) {
    throw new Error('Safepay did not return a secure checkout URL.');
  }

  return { trackerId: tracker.token, checkoutUrl };
};

export const verifySafepayWebhookSignature = (rawBody, signature, secret) => {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string' || !secret) return false;
  const providedSignature = signature.trim().replace(/^sha512=/i, '').toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(providedSignature)) return false;
  const expectedSignature = createHmac('sha512', secret).update(rawBody).digest();
  const receivedSignature = Buffer.from(providedSignature, 'hex');
  return receivedSignature.length === expectedSignature.length
    && timingSafeEqual(receivedSignature, expectedSignature);
};
