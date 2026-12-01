import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { getAdminCoupons } from '../controllers/couponController.js'
import Coupon from '../models/Coupon.js'
import Order from '../models/Order.js'

test('returns non-cancelled coupon uses, unique customers, and relief grouped by currency', async () => {
  const originalFind = Coupon.find
  const originalAggregate = Order.aggregate
  const customerOne = new mongoose.Types.ObjectId('111111111111111111111111')
  const customerTwo = new mongoose.Types.ObjectId('222222222222222222222222')
  const coupons = [{ code: 'SAVE10' }, { code: 'NEW15' }]

  Coupon.find = () => ({ sort: () => ({ lean: async () => coupons }) })
  Order.aggregate = async (pipeline) => {
    assert.equal(pipeline[0].$match.status.$ne, 'cancelled')
    return [
      {
        _id: { code: 'SAVE10', currency: 'PKR' },
        usageCount: 2,
        customerIds: [customerOne, customerTwo],
        totalRelief: 500,
      },
      {
        _id: { code: 'SAVE10', currency: 'USD' },
        usageCount: 1,
        customerIds: [customerTwo],
        totalRelief: 10,
      },
    ]
  }

  try {
    const response = {
      statusCode: null,
      body: null,
      status(statusCode) {
        this.statusCode = statusCode
        return this
      },
      json(body) {
        this.body = body
        return this
      },
    }

    await getAdminCoupons({}, response, (error) => { throw error })

    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.body, [
      {
        code: 'SAVE10',
        usageCount: 3,
        uniqueCustomerCount: 2,
        reliefByCurrency: { PKR: 500, USD: 10 },
      },
      {
        code: 'NEW15',
        usageCount: 0,
        uniqueCustomerCount: 0,
        reliefByCurrency: { PKR: 0 },
      },
    ])
  } finally {
    Coupon.find = originalFind
    Order.aggregate = originalAggregate
  }
})
