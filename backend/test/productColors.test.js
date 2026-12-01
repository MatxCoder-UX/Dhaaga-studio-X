import assert from 'node:assert/strict';
import test from 'node:test';
import { readProductColors } from '../controllers/productController.js';

test('normalizes valid product colors and preserves their availability', () => {
  const result = readProductColors([
    { name: ' Navy ', hex: '#273653', isAvailable: true },
    { name: 'White', hex: '#f7f5ef', isAvailable: false },
  ]);

  assert.deepEqual(result, {
    value: [
      { name: 'Navy', hex: '#273653', isAvailable: true },
      { name: 'White', hex: '#F7F5EF', isAvailable: false },
    ],
  });
});

test('rejects invalid and duplicate product colors', () => {
  assert.match(readProductColors([{ name: 'Blue', hex: 'blue' }]).error, /valid six-digit hex color/);
  assert.match(readProductColors([
    { name: 'Navy', hex: '#273653' },
    { name: ' navy ', hex: '#273653' },
  ]).error, /only be added once/);
});

test('preserves existing colors when an update omits the color field', () => {
  const existingColors = [{ name: 'Black', hex: '#252525', isAvailable: false }];

  assert.deepEqual(readProductColors(undefined, existingColors), { value: existingColors });
});
