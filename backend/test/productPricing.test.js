import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCouponDiscount, normalizeCouponCode } from '../services/couponService.js';
import { getProductPrice } from '../services/productPricing.js';

const now = Date.parse('2026-11-19T12:00:00.000Z');

test('applies the percentage discount while the Hot Sale is active', () => {
  const product = {
    price: 250,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleEndsAt: new Date(now + 60_000),
  };

  assert.equal(getProductPrice(product, now), 200);
});

test('returns the regular price when the Hot Sale has expired', () => {
  const product = {
    price: 250,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleEndsAt: new Date(now),
  };

  assert.equal(getProductPrice(product, now), 250);
});

test('returns the regular price for products not selected for Hot Sale', () => {
  const product = {
    price: 250,
    isHotSale: false,
    saleDiscountPercent: 20,
    saleEndsAt: new Date(now + 60_000),
  };

  assert.equal(getProductPrice(product, now), 250);
});

test('normalizes coupon codes and rounds percentage savings to cents', () => {
  assert.equal(normalizeCouponCode('  home10 '), 'HOME10');
  assert.equal(calculateCouponDiscount(123.45, 10), 12.35);
});
