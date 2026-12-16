import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOrderAuditSignals } from '../services/orderAuditor.js';

test('order AI audit signals contain no customer identity or raw contact details', () => {
  const signals = buildOrderAuditSignals({
    order: {
      user: 'private-user-id',
      shippingAddress: {
        fullName: 'Private Customer',
        phone: '+92 300 1234567',
        address: 'Private street address',
        city: 'Lahore',
        postalCode: '54000',
      },
      paymentMethod: 'cash_on_delivery',
      total: 24000,
    },
    orderHistoryCount: 2,
  });

  assert.deepEqual(signals, {
    addressComplete: true,
    phoneLooksValid: true,
    orderHistoryCount: 2,
    paymentMethod: 'cash_on_delivery',
    amountBand: 'medium',
  });
  assert.equal(JSON.stringify(signals).includes('Private Customer'), false);
  assert.equal(JSON.stringify(signals).includes('Private street address'), false);
  assert.equal(JSON.stringify(signals).includes('+92 300 1234567'), false);
});
