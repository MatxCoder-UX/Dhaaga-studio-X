import assert from 'node:assert/strict';
import test from 'node:test';
import Product from '../models/Product.js';
import {
  getProductSaleStatus,
  parseProductSaleSchedule,
  recordProductSaleChange,
} from '../services/productSales.js';

const now = new Date('2026-12-08T06:00:00.000Z');

test('sale schedule accepts a percentage and a future end time', () => {
  const result = parseProductSaleSchedule({
    discountPercent: 20,
    startsAt: '2026-12-08T06:00:00.000Z',
    endsAt: '2026-12-09T06:00:00.000Z',
  }, now.getTime());

  assert.equal(result.error, undefined);
  assert.equal(result.value.discountPercent, 20);
  assert.equal(result.value.startsAt.toISOString(), '2026-12-08T06:00:00.000Z');
});

test('sale schedule rejects invalid percentages, invalid dates, and non-future end times', () => {
  const validSchedule = {
    discountPercent: 20,
    startsAt: '2026-12-08T06:00:00.000Z',
    endsAt: '2026-12-09T06:00:00.000Z',
  };

  assert.match(parseProductSaleSchedule({ ...validSchedule, discountPercent: 101 }, now.getTime()).error, /percentage/);
  assert.match(parseProductSaleSchedule({ ...validSchedule, endsAt: 'invalid' }, now.getTime()).error, /valid sale/);
  assert.match(parseProductSaleSchedule({ ...validSchedule, endsAt: '2026-12-08T05:00:00.000Z' }, now.getTime()).error, /after the start/);
  assert.match(parseProductSaleSchedule({
    ...validSchedule,
    startsAt: '2026-12-08T05:00:00.000Z',
    endsAt: '2026-12-08T06:00:00.000Z',
  }, now.getTime()).error, /future/);
});

test('sale status distinguishes scheduled, active, ended, and cancelled records', () => {
  const sale = {
    startsAt: '2026-12-08T06:00:00.000Z',
    endsAt: '2026-12-08T08:00:00.000Z',
  };

  assert.equal(getProductSaleStatus({ ...sale, startsAt: '2026-12-08T07:00:00.000Z' }, now.getTime()), 'scheduled');
  assert.equal(getProductSaleStatus(sale, now.getTime()), 'active');
  assert.equal(getProductSaleStatus(sale, Date.parse('2026-12-08T08:00:00.000Z')), 'ended');
  assert.equal(getProductSaleStatus({ ...sale, cancelledAt: now }, now.getTime()), 'cancelled');
});

test('replacing a scheduled sale preserves its history and marks the earlier sale cancelled', () => {
  const product = {
    name: 'Cotton Kurta',
    price: 2500,
    isHotSale: true,
    saleDiscountPercent: 10,
    saleStartsAt: new Date('2026-12-08T07:00:00.000Z'),
    saleEndsAt: new Date('2026-12-09T07:00:00.000Z'),
    saleHistory: [],
  };

  recordProductSaleChange(product, {
    name: product.name,
    price: product.price,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleStartsAt: new Date('2026-12-08T08:00:00.000Z'),
    saleEndsAt: new Date('2026-12-09T08:00:00.000Z'),
  }, now);

  assert.equal(product.saleHistory.length, 2);
  assert.equal(product.saleHistory[0].discountPercent, 10);
  assert.equal(product.saleHistory[0].cancelledAt.toISOString(), now.toISOString());
  assert.equal(product.saleHistory[1].discountPercent, 20);
  assert.equal(product.saleHistory[1].cancelledAt, null);
});

test('sale history entries validate on the Product model', async () => {
  const product = new Product({
    name: 'Cotton Kurta',
    slug: 'cotton-kurta',
    description: 'A cotton kurta.',
    category: 'Kurtas & Tunics',
    imageUrl: 'https://example.com/cotton-kurta.jpg',
    price: 2500,
    stock: 5,
  });
  const nextSale = {
    name: product.name,
    price: product.price,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleStartsAt: new Date('2026-12-08T06:00:00.000Z'),
    saleEndsAt: new Date('2026-12-09T06:00:00.000Z'),
  };

  recordProductSaleChange(product, nextSale, now);
  await product.validate();

  assert.equal(product.saleHistory.length, 1);
  assert.equal(product.saleHistory[0].productName, 'Cotton Kurta');
  assert.equal(product.saleHistory[0].basePrice, 2500);
});
