import assert from 'node:assert/strict';
import test from 'node:test';
import { readProductSizes } from '../controllers/productController.js';

test('normalizes admin size lists and preserves existing values when omitted', () => {
  assert.deepEqual(readProductSizes(' S \nM\nL '), { value: ['S', 'M', 'L'] });
  assert.deepEqual(readProductSizes(' \n '), { value: [] });
  assert.deepEqual(readProductSizes(undefined, ['One size']), { value: ['One size'] });
});

test('rejects duplicate, oversized, and malformed product size lists', () => {
  assert.match(readProductSizes(['M', 'm']).error, /added once/);
  assert.match(readProductSizes(['x'.repeat(33)]).error, /1 to 32 characters/);
  assert.match(readProductSizes(Array.from({ length: 21 }, (_, index) => `Size ${index}`)).error, /up to 20/);
  assert.match(readProductSizes([1]).error, /1 to 32 characters/);
});
