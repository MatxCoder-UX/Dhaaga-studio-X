import assert from 'node:assert/strict';
import test from 'node:test';
import { readProductImages } from '../controllers/productController.js';

test('normalizes valid product gallery URLs and removes blanks and duplicates', () => {
  assert.deepEqual(readProductImages([
    ' https://cdn.example.com/product-front.webp ',
    '',
    'https://cdn.example.com/product-front.webp',
    '/uploads/product-side.webp',
  ]), {
    value: [
      'https://cdn.example.com/product-front.webp',
      '/uploads/product-side.webp',
    ],
  });
});

test('rejects invalid gallery URLs and more than eight images', () => {
  assert.match(readProductImages(['javascript:alert(1)']).error, /valid image URL/);
  assert.match(readProductImages(Array(9).fill('/uploads/product.webp')).error, /up to 8/);
});

test('preserves existing gallery images when an update omits the image field', () => {
  const existingImages = ['/uploads/product-side.webp'];
  assert.deepEqual(readProductImages(undefined, existingImages), { value: existingImages });
});
