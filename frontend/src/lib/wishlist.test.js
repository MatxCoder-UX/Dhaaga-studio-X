import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeWishlistIds } from './wishlist.js'

test('wishlist storage accepts unique, non-empty product IDs only', () => {
  assert.deepEqual(normalizeWishlistIds(['product-1', ' product-1 ', '', null, 3, 'product-2']), [
    'product-1',
    'product-2',
  ])
})

test('invalid wishlist storage shapes produce an empty list', () => {
  assert.deepEqual(normalizeWishlistIds(null), [])
  assert.deepEqual(normalizeWishlistIds({ productId: 'product-1' }), [])
})
