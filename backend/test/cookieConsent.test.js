import test from 'node:test';
import assert from 'node:assert/strict';
import { COOKIE_CONSENT_POLICY_VERSION, parseCookieConsent } from '../services/cookieConsent.js';

const visitorId = 'c0a80123-4567-489a-bcde-1234567890ab';
const validChoice = { visitorId, choice: 'accepted', policyVersion: COOKIE_CONSENT_POLICY_VERSION };

test('parses valid consent and stores only a deterministic SHA-256 visitor hash', () => {
  const result = parseCookieConsent(validChoice);
  assert.equal(result.value.choice, 'accepted');
  assert.equal(result.value.policyVersion, COOKIE_CONSENT_POLICY_VERSION);
  assert.match(result.value.visitorHash, /^[a-f0-9]{64}$/);
  assert.equal('visitorId' in result.value, false);
  assert.equal(result.value.visitorHash, parseCookieConsent(validChoice).value.visitorHash);
});

test('rejects invalid IDs, choices, and stale policy versions', () => {
  assert.equal(parseCookieConsent({ ...validChoice, visitorId: 'not-an-id' }).status, 400);
  assert.equal(parseCookieConsent({ ...validChoice, choice: 'maybe' }).status, 400);
  assert.equal(parseCookieConsent({ ...validChoice, policyVersion: 'older-version' }).status, 409);
});
