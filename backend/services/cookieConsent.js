import { createHash } from 'node:crypto';

export const COOKIE_CONSENT_POLICY_VERSION = '2026-12-08';

const visitorIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const parseCookieConsent = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Submit a valid cookie preference.', status: 400 };
  }
  if (typeof body.visitorId !== 'string' || !visitorIdPattern.test(body.visitorId)) {
    return { error: 'A valid browser preference ID is required.', status: 400 };
  }
  if (!['accepted', 'denied'].includes(body.choice)) {
    return { error: 'Choose whether to accept or deny optional cookies.', status: 400 };
  }
  if (body.policyVersion !== COOKIE_CONSENT_POLICY_VERSION) {
    return { error: 'Cookie information has changed. Refresh the page and choose again.', status: 409 };
  }

  return {
    value: {
      visitorHash: createHash('sha256').update(body.visitorId).digest('hex'),
      choice: body.choice,
      policyVersion: COOKIE_CONSENT_POLICY_VERSION,
    },
  };
};
