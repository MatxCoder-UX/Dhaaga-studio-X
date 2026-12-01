import { Router } from 'express'
import mongoose from 'mongoose'
import Review from '../models/Review.js'
import Order from '../models/Order.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/product/:productId', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product.' })
    }
    const reviews = await Review.find({ product: req.params.productId })
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .lean()
    return res.status(200).json(reviews)
  } catch (error) {
    return next(error)
  }
})

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { productId, orderId, rating, comment } = req.body || {}
    if (!mongoose.isValidObjectId(productId) || !mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ message: 'Select a valid delivered product.' })
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Choose a rating from 1 to 5.' })
    }
    const cleanComment = typeof comment === 'string' ? comment.trim() : ''
    if (cleanComment.length < 3 || cleanComment.length > 1000) {
      return res.status(400).json({ message: 'Write a review between 3 and 1000 characters.' })
    }

    const order = await Order.findOne({
      _id: orderId,
      user: req.user._id,
      status: 'delivered',
      'items.product': productId,
    })
    if (!order) {
      return res.status(403).json({ message: 'Reviews are available only after the product is delivered.' })
    }

    const existing = await Review.findOne({ product: productId, user: req.user._id, order: orderId })
    if (existing) return res.status(409).json({ message: 'You have already reviewed this delivered product.' })

    const review = await Review.create({
      product: productId,
      user: req.user._id,
      order: orderId,
      rating,
      comment: cleanComment,
    })
    await review.populate('user', 'name')
    return res.status(201).json({ message: 'Thank you for your review.', review })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'You have already reviewed this product.' })
    return next(error)
  }
})

router.get('/admin', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const reviews = await Review.find()
      .populate('user', 'name email')
      .populate('product', 'name imageUrl category')
      .populate('order', 'orderNumber')
      .sort({ createdAt: -1 })
      .lean()
    return res.status(200).json(reviews)
  } catch (error) {
    return next(error)
  }
})

export default router
