import assert from 'node:assert/strict'
import test from 'node:test'
import { getProductPrice } from '../services/productPricing.js'

const product = {
  price: 1000,
  isHotSale: true,
  saleDiscountPercent: 25,
  saleStartsAt: '2026-01-02T00:00:00.000Z',
  saleEndsAt: '2026-01-03T00:00:00.000Z',
}

test('scheduled discount activates at its start and expires at its end', () => {
  assert.equal(getProductPrice(product, Date.parse('2026-01-01T23:59:59.999Z')), 1000)
  assert.equal(getProductPrice(product, Date.parse('2026-01-02T00:00:00.000Z')), 750)
  assert.equal(getProductPrice(product, Date.parse('2026-01-03T00:00:00.000Z')), 1000)
})

test('inactive or invalid discounts leave the regular price unchanged', () => {
  assert.equal(getProductPrice({ ...product, isHotSale: false }, Date.parse('2026-01-02T12:00:00.000Z')), 1000)
  assert.equal(getProductPrice({ ...product, saleStartsAt: 'not-a-date' }, Date.parse('2026-01-02T12:00:00.000Z')), 1000)
})
