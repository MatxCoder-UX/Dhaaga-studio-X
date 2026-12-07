import assert from 'node:assert/strict';
import test from 'node:test';
import StoreSettings from '../models/StoreSettings.js';
import { getContactSettings } from '../controllers/settingsController.js';

test('returns empty public contact settings when no settings document exists', async () => {
  const originalFindOne = StoreSettings.findOne;
  const response = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let forwardedError;

  try {
    StoreSettings.findOne = () => ({ lean: async () => null });
    await getContactSettings({}, response, (error) => { forwardedError = error; });
  } finally {
    StoreSettings.findOne = originalFindOne;
  }

  assert.equal(forwardedError, undefined);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.settings.contactEmail, '');
  assert.equal(Object.values(response.body.settings).every((value) => value === ''), true);
});
