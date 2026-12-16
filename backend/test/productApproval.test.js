import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { reviewSellerProduct } from '../controllers/productController.js'
import Product from '../models/Product.js'

const createResponse = () => ({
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
})

test('admin approval publishes a pending seller product', async () => {
  const productId = new mongoose.Types.ObjectId()
  const product = {
    seller: { isActive: true, isArchived: false },
    approvalStatus: 'pending',
    approvalNote: '',
    isActive: true,
    saveCalled: false,
    async save() {
      this.saveCalled = true
    },
  }
  const originalFindOne = Product.findOne
  let receivedFilter
  Product.findOne = (filter) => {
    receivedFilter = filter
    return { populate: async () => product }
  }
  const response = createResponse()

  try {
    await reviewSellerProduct({
      params: { id: productId.toString() },
      body: { status: 'approved' },
    }, response, (error) => { throw error })

    assert.deepEqual(receivedFilter, {
      _id: productId.toString(),
      seller: { $ne: null },
      approvalStatus: 'pending',
    })
    assert.equal(response.statusCode, 200)
    assert.equal(response.body.product, product)
    assert.equal(product.approvalStatus, 'approved')
    assert.equal(product.isActive, true)
    assert.equal(product.saveCalled, true)
  } finally {
    Product.findOne = originalFindOne
  }
})

test('admin approval rejects inactive seller accounts without publishing', async () => {
  const productId = new mongoose.Types.ObjectId()
  const product = {
    seller: { isActive: false, isArchived: false },
    approvalStatus: 'pending',
    isActive: true,
    saveCalled: false,
    async save() {
      this.saveCalled = true
    },
  }
  const originalFindOne = Product.findOne
  Product.findOne = () => ({ populate: async () => product })
  const response = createResponse()

  try {
    await reviewSellerProduct({
      params: { id: productId.toString() },
      body: { status: 'approved' },
    }, response, (error) => { throw error })

    assert.equal(response.statusCode, 409)
    assert.match(response.body.message, /inactive/)
    assert.equal(product.approvalStatus, 'pending')
    assert.equal(product.saveCalled, false)
  } finally {
    Product.findOne = originalFindOne
  }
})

test('admin rejection records the required reason for the seller', async () => {
  const productId = new mongoose.Types.ObjectId()
  const product = {
    seller: { isActive: true, isArchived: false },
    approvalStatus: 'pending',
    approvalNote: '',
    rejectionReason: '',
    isActive: true,
    async save() {},
  }
  const originalFindOne = Product.findOne
  Product.findOne = () => ({ populate: async () => product })
  const response = createResponse()

  try {
    await reviewSellerProduct({
      params: { id: productId.toString() },
      body: { status: 'rejected', rejectionReason: 'Please add clear product photos.' },
    }, response, (error) => { throw error })

    assert.equal(response.statusCode, 200)
    assert.equal(product.approvalStatus, 'rejected')
    assert.equal(product.isActive, false)
    assert.equal(product.rejectionReason, 'Please add clear product photos.')
    assert.equal(product.approvalNote, 'Please add clear product photos.')
  } finally {
    Product.findOne = originalFindOne
  }
})

test('admin cannot reject a seller listing without a clear reason', async () => {
  const response = createResponse()
  await reviewSellerProduct({
    params: { id: new mongoose.Types.ObjectId().toString() },
    body: { status: 'rejected', rejectionReason: 'no' },
  }, response, (error) => { throw error })

  assert.equal(response.statusCode, 400)
  assert.match(response.body.message, /rejection reason/i)
})
