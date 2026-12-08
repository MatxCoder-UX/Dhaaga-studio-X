import assert from 'node:assert/strict'
import test from 'node:test'
import { formatSaleCountdown, getSalePrice, getSaleStatus, getSaleTimeRemaining, isSaleActive, isSaleScheduled } from './sales.js'

const now = Date.parse('2026-11-19T12:00:00.000Z')

test('active sale prices are discounted from the regular price', () => {
  const product = {
    price: 250,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleEndsAt: new Date(now + 60_000).toISOString(),
  }

  assert.equal(isSaleActive(product, now), true)
  assert.equal(getSalePrice(product, now), 200)
})

test('expired sale returns the regular price and a zero, non-negative countdown', () => {
  const product = {
    price: 250,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleEndsAt: new Date(now).toISOString(),
  }

  assert.equal(isSaleActive(product, now), false)
  assert.equal(getSalePrice(product, now), 250)
  assert.equal(getSaleTimeRemaining(product.saleEndsAt, now), 0)
  assert.equal(formatSaleCountdown(0), '00:00:00')
})

test('scheduled sale shows its countdown before activation and applies the discount at start', () => {
  const startsAt = now + 60_000
  const product = {
    price: 250,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleStartsAt: new Date(startsAt).toISOString(),
    saleEndsAt: new Date(startsAt + 60_000).toISOString(),
  }

  assert.equal(isSaleScheduled(product, now), true)
  assert.equal(isSaleActive(product, now), false)
  assert.equal(getSalePrice(product, now), 250)
  assert.equal(isSaleScheduled(product, startsAt), false)
  assert.equal(isSaleActive(product, startsAt), true)
  assert.equal(getSalePrice(product, startsAt), 200)
})

test('sale history status updates with time and respects a cancellation', () => {
  const sale = {
    startsAt: new Date(now + 60_000).toISOString(),
    endsAt: new Date(now + 120_000).toISOString(),
  }

  assert.equal(getSaleStatus(sale, now), 'scheduled')
  assert.equal(getSaleStatus(sale, now + 60_000), 'active')
  assert.equal(getSaleStatus(sale, now + 120_000), 'ended')
  assert.equal(getSaleStatus({ ...sale, cancelledAt: new Date(now).toISOString() }, now), 'cancelled')
})
