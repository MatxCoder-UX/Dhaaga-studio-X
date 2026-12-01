import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPrice } from './currency.js'

test('formats new product prices as whole Pakistani rupees', () => {
  assert.equal(formatPrice(2250), 'Rs 2,250')
})

test('keeps older order snapshots in their stored currency', () => {
  assert.equal(formatPrice(250, 'USD'), '$250')
})
