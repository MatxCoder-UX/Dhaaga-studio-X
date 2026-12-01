import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOrderItems, resolveOrderItemColor, resolveOrderItemSize } from '../services/orderItemOptions.js';

const productId = '507f1f77bcf86cd799439011';
const product = {
  name: 'Sunglasses',
  colors: [
    { name: 'Silver', hex: '#C0C0C0', isAvailable: true },
    { name: 'Black', hex: '#222222', isAvailable: false },
  ],
};

test('keeps different colors as separate order lines and combines duplicate variants', () => {
  const parsed = parseOrderItems({
    items: [
      { productId, color: 'Silver', quantity: 1 },
      { productId, color: 'silver', quantity: 2 },
      { productId, color: 'Black', quantity: 1 },
    ],
  });

  assert.deepEqual(parsed, {
    value: [
      { productId, colorName: 'Silver', sizeName: '', quantity: 3 },
      { productId, colorName: 'Black', sizeName: '', quantity: 1 },
    ],
  });
});

test('requires a valid color for products that offer color options', () => {
  assert.deepEqual(resolveOrderItemColor(product, ''), {
    error: 'Choose an available color for Sunglasses.',
  });
  assert.deepEqual(resolveOrderItemColor(product, 'Black'), {
    error: 'Choose an available color for Sunglasses.',
  });
  assert.deepEqual(resolveOrderItemColor(product, 'silver'), {
    color: { name: 'Silver', hex: '#C0C0C0' },
  });
});

test('rejects unknown colors and colors supplied for products without options', () => {
  assert.match(resolveOrderItemColor(product, 'Blue').error, /available color/);
  assert.deepEqual(resolveOrderItemColor({ name: 'Plain product', colors: [] }, ''), { color: null });
  assert.match(resolveOrderItemColor({ name: 'Plain product', colors: [] }, 'Blue').error, /does not have color options/);
});

test('keeps sizes as distinct order variants and combines duplicate selections', () => {
  const parsed = parseOrderItems({
    items: [
      { productId, color: 'Black', size: 'M', quantity: 1 },
      { productId, color: 'black', size: 'm', quantity: 2 },
      { productId, color: 'Black', size: 'L', quantity: 1 },
    ],
  });

  assert.deepEqual(parsed, {
    value: [
      { productId, colorName: 'Black', sizeName: 'M', quantity: 3 },
      { productId, colorName: 'Black', sizeName: 'L', quantity: 1 },
    ],
  });
});

test('requires a valid size when a product offers size options', () => {
  const sizedProduct = { name: 'Everyday Tee', sizes: ['S', 'M', 'L'] };
  assert.deepEqual(resolveOrderItemSize(sizedProduct, ''), {
    error: 'Choose an available size for Everyday Tee.',
  });
  assert.deepEqual(resolveOrderItemSize(sizedProduct, 'm'), { size: 'M' });
  assert.match(resolveOrderItemSize(sizedProduct, 'XL').error, /available size/);
  assert.deepEqual(resolveOrderItemSize({ name: 'Sunglasses', sizes: [] }, ''), { size: '' });
  assert.match(resolveOrderItemSize({ name: 'Sunglasses', sizes: [] }, 'M').error, /does not have size options/);
});

test('rejects invalid order size values', () => {
  assert.match(parseOrderItems({
    items: [{ productId, size: 2, quantity: 1 }],
  }).error, /valid product size/);
  assert.match(parseOrderItems({
    items: [{ productId, size: 'x'.repeat(33), quantity: 1 }],
  }).error, /valid product size/);
});
