import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { parseCouponDetails, updateSellerCoupon } from '../controllers/couponController.js'
import { readSellerProduct } from '../controllers/sellerController.js'
import Coupon from '../models/Coupon.js'
import Product from '../models/Product.js'

test('seller product input accepts recommendation and scheduled sale settings', () => {
  const startsAt = new Date(Date.now() + 60 * 60 * 1000)
  const endsAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const result = readSellerProduct({
    name: 'Seller Cotton Tee',
    description: 'A cotton T-shirt.',
    department: 'menswear',
    category: 'T-Shirts',
    imageUrl: 'https://example.com/cotton-tee.webp',
    price: 2500,
    stock: 5,
    isActive: false,
    isFeatured: true,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleStartsAt: startsAt.toISOString(),
    saleEndsAt: endsAt.toISOString(),
  })

  assert.equal(result.error, undefined)
  assert.equal(result.value.isActive, true)
  assert.equal(result.value.isFeatured, true)
  assert.equal(result.value.isHotSale, true)
  assert.equal(result.value.saleDiscountPercent, 20)
  assert.equal(result.value.saleStartsAt.toISOString(), startsAt.toISOString())
  assert.equal(result.value.saleEndsAt.toISOString(), endsAt.toISOString())
})

test('seller product input rejects a sale that has already ended', () => {
  const result = readSellerProduct({
    name: 'Expired Sale Tee',
    description: 'A cotton T-shirt.',
    department: 'menswear',
    category: 'T-Shirts',
    imageUrl: 'https://example.com/cotton-tee.webp',
    price: 2500,
    stock: 5,
    isHotSale: true,
    saleDiscountPercent: 20,
    saleStartsAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    saleEndsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  })

  assert.match(result.error, /end time must be in the future/)
})

test('seller product input accepts the same color and dimension details as admin listings', () => {
  const result = readSellerProduct({
    name: 'Seller Color Tee',
    description: 'A cotton T-shirt.',
    department: 'menswear',
    category: 'T-Shirts',
    imageUrl: 'https://example.com/color-tee.webp',
    images: ['https://example.com/color-tee-back.webp'],
    price: 2500,
    stock: 5,
    features: 'Soft cotton\nRelaxed fit',
    uses: 'Everyday wear',
    material: 'Cotton',
    dimensions: 'Length 70 cm',
    colors: [{ name: 'Navy', hex: '#273653', isAvailable: true }],
  })

  assert.equal(result.error, undefined)
  assert.deepEqual(result.value.colors, [{ name: 'Navy', hex: '#273653', isAvailable: true }])
  assert.deepEqual(result.value.images, ['https://example.com/color-tee-back.webp'])
  assert.deepEqual(result.value.features, ['Soft cotton', 'Relaxed fit'])
  assert.deepEqual(result.value.uses, ['Everyday wear'])
  assert.equal(result.value.material, 'Cotton')
  assert.equal(result.value.dimensions, 'Length 70 cm')
})

test('seller coupons must target at least one product', async () => {
  const sellerId = new mongoose.Types.ObjectId()
  const result = await parseCouponDetails({
    code: 'MINE10',
    discountPercent: 10,
    productIds: [],
  }, sellerId)

  assert.match(result.error, /at least one/)
})

test('seller coupons can target owned unpublished products but not rejected ones', async () => {
  const sellerId = new mongoose.Types.ObjectId()
  const productId = new mongoose.Types.ObjectId()
  const originalCountDocuments = Product.countDocuments
  let receivedFilter
  Product.countDocuments = async (filter) => {
    receivedFilter = filter
    return 1
  }

  try {
    const result = await parseCouponDetails({
      code: 'MINE15',
      discountPercent: 15,
      productIds: [productId.toString()],
      expiresAt: '',
      seller: new mongoose.Types.ObjectId().toString(),
    }, sellerId)

    assert.equal(result.error, undefined)
    assert.equal(receivedFilter.seller.toString(), sellerId.toString())
    assert.deepEqual(receivedFilter._id.$in, [productId.toString()])
    assert.deepEqual(receivedFilter.approvalStatus, { $ne: 'rejected' })
    assert.equal(receivedFilter.isActive, undefined)
    assert.equal(result.value.seller.toString(), sellerId.toString())
  } finally {
    Product.countDocuments = originalCountDocuments
  }
})

test('seller coupons reject products that do not belong to the seller', async () => {
  const sellerId = new mongoose.Types.ObjectId()
  const productId = new mongoose.Types.ObjectId()
  const originalCountDocuments = Product.countDocuments
  Product.countDocuments = async () => 0

  try {
    const result = await parseCouponDetails({
      code: 'MINE20',
      discountPercent: 20,
      productIds: [productId.toString()],
    }, sellerId)
    assert.match(result.error, /your own products/)
  } finally {
    Product.countDocuments = originalCountDocuments
  }
})

test('seller coupon updates are scoped to the authenticated seller', async () => {
  const sellerId = new mongoose.Types.ObjectId()
  const couponId = new mongoose.Types.ObjectId()
  const originalFindOneAndUpdate = Coupon.findOneAndUpdate
  let receivedFilter
  Coupon.findOneAndUpdate = async (filter, update) => {
    receivedFilter = filter
    assert.deepEqual(update, { isActive: false })
    return { isActive: false }
  }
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

  try {
    await updateSellerCoupon({
      params: { id: couponId.toString() },
      body: { isActive: false },
      user: { _id: sellerId },
    }, response, (error) => { throw error })

    assert.equal(response.statusCode, 200)
    assert.equal(receivedFilter._id.toString(), couponId.toString())
    assert.equal(receivedFilter.seller.toString(), sellerId.toString())
  } finally {
    Coupon.findOneAndUpdate = originalFindOneAndUpdate
  }
})
