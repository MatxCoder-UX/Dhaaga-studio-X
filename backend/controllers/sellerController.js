import mongoose from 'mongoose';
import Complaint from '../models/Complaint.js';
import Coupon from '../models/Coupon.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { parseCouponDetails } from './couponController.js';
import { readProduct } from './productController.js';
import { getApprovedProductDepartments } from '../services/productCategories.js';
import {
  canAdvanceSellerItemStatus,
  sellerItemStatusTransitions,
} from '../services/marketplaceService.js';
import { createProductSaleHistoryEntry, recordProductSaleChange } from '../services/productSales.js';

const sameId = (left, right) => left?.toString() === right?.toString();

export const readSellerProduct = (body, existingProduct = null, departments) => {
  const result = readProduct({
    ...(body || {}),
    isActive: true,
  }, existingProduct, departments);
  if (result.error) return result;
  if (result.value.isHotSale && result.value.saleEndsAt?.getTime() <= Date.now()) {
    return { error: 'Hot Sale end time must be in the future.' };
  }
  return result;
};

const sellerOrderResponse = (order, sellerId) => {
  const settlement = order.sellerSettlements?.find((entry) => sameId(entry.seller, sellerId));
  const items = order.items
    .filter((item) => sameId(item.seller, sellerId))
    .map((item) => ({
      product: item.product,
      name: item.name,
      imageUrl: item.imageUrl,
      price: item.price,
      quantity: item.quantity,
      color: item.color,
      size: item.size,
      fulfillmentStatus: order.status === 'delivered'
        ? 'delivered'
        : item.fulfillmentStatus || 'pending',
    }));

  return {
    _id: order._id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    customerName: order.user?.name || 'Customer',
    shippingAddress: order.shippingAddress,
    items,
    settlement: settlement ? {
      grossAmount: settlement.grossAmount,
      discountAmount: settlement.discountAmount,
      commissionPercent: settlement.commissionPercent,
      commissionAmount: settlement.commissionAmount,
      payoutAmount: settlement.payoutAmount,
      status: settlement.status,
    } : null,
  };
};

export const getSellerDashboard = async (req, res, next) => {
  try {
    const sellerId = req.user._id;
    const [
      products,
      productCount,
      coupons,
      orders,
      sales,
      settlementTotals,
      lowStockProducts,
      lowStockCount,
    ] = await Promise.all([
      Product.find({ seller: sellerId }).sort({ updatedAt: -1 }).limit(100).lean(),
      Product.countDocuments({ seller: sellerId }),
      Coupon.find({ seller: sellerId })
        .select('code discountPercent productIds expiresAt isActive')
        .sort({ createdAt: -1 })
        .lean(),
      Order.find({ 'items.seller': sellerId })
        .select('orderNumber user items shippingAddress status paymentStatus currency sellerSettlements createdAt')
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Order.aggregate([
        { $match: { 'items.seller': sellerId, status: { $ne: 'cancelled' } } },
        { $unwind: '$items' },
        { $match: { 'items.seller': sellerId } },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            unitsSold: { $sum: '$items.quantity' },
            grossSales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            orderIds: { $addToSet: '$_id' },
          },
        },
        {
          $project: {
            name: 1,
            unitsSold: 1,
            grossSales: 1,
            orderCount: { $size: '$orderIds' },
          },
        },
        { $sort: { unitsSold: -1, grossSales: -1 } },
        { $limit: 10 },
      ]),
      Order.aggregate([
        { $match: { 'sellerSettlements.seller': sellerId } },
        { $unwind: '$sellerSettlements' },
        { $match: { 'sellerSettlements.seller': sellerId } },
        {
          $group: {
            _id: null,
            pendingPayout: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentStatus', 'paid'] },
                      { $ne: ['$status', 'cancelled'] },
                      { $eq: ['$sellerSettlements.status', 'pending'] },
                    ],
                  },
                  '$sellerSettlements.payoutAmount',
                  0,
                ],
              },
            },
            awaitingPayment: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$paymentStatus', 'paid'] },
                      { $ne: ['$status', 'cancelled'] },
                      { $eq: ['$sellerSettlements.status', 'pending'] },
                    ],
                  },
                  '$sellerSettlements.payoutAmount',
                  0,
                ],
              },
            },
            settledPayout: {
              $sum: {
                $cond: [
                  { $eq: ['$sellerSettlements.status', 'settled'] },
                  '$sellerSettlements.payoutAmount',
                  0,
                ],
              },
            },
            commissionTotal: {
              $sum: {
                $cond: [
                  { $ne: ['$status', 'cancelled'] },
                  '$sellerSettlements.commissionAmount',
                  0,
                ],
              },
            },
          },
        },
      ]),
      Product.find({
        seller: sellerId,
        isActive: true,
        approvalStatus: 'approved',
        stock: { $lte: 5 },
      })
        .select('name stock imageUrl')
        .sort({ stock: 1, name: 1 })
        .limit(20)
        .lean(),
      Product.countDocuments({
        seller: sellerId,
        isActive: true,
        approvalStatus: 'approved',
        stock: { $lte: 5 },
      }),
    ]);

    const sellerOrders = orders.map((order) => sellerOrderResponse(order, sellerId));
    const orderNumbers = sellerOrders.map(({ orderNumber }) => orderNumber);
    const [complaintRecords, orderTotals] = await Promise.all([
      Complaint.find({
        $or: [
          { sellers: sellerId },
          { orderNumber: { $in: orderNumbers } },
        ],
      })
        .select('orderNumber subject message status createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Order.aggregate([
        { $match: { 'items.seller': sellerId, status: { $ne: 'cancelled' } } },
        { $unwind: '$items' },
        { $match: { 'items.seller': sellerId } },
        {
          $group: {
            _id: null,
            orderIds: { $addToSet: '$_id' },
            unitsSold: { $sum: '$items.quantity' },
            grossSales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        {
          $project: {
            orders: { $size: '$orderIds' },
            unitsSold: 1,
            grossSales: 1,
          },
        },
      ]),
    ]);

    const totals = orderTotals[0] || {};
    const settlement = settlementTotals[0] || {};

    return res.status(200).json({
      products,
      productCount,
      coupons,
      orders: sellerOrders,
      complaints: complaintRecords,
      topProducts: sales,
      lowStockProducts,
      metrics: {
        orderCount: totals.orders || 0,
        unitsSold: totals.unitsSold || 0,
        grossSales: Math.round((totals.grossSales || 0) * 100) / 100,
        commissionTotal: Math.round((settlement.commissionTotal || 0) * 100) / 100,
        awaitingPayment: Math.round((settlement.awaitingPayment || 0) * 100) / 100,
        pendingPayout: Math.round((settlement.pendingPayout || 0) * 100) / 100,
        settledPayout: Math.round((settlement.settledPayout || 0) * 100) / 100,
        lowStockCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const createSellerProduct = async (req, res, next) => {
  try {
    const departments = await getApprovedProductDepartments();
    const result = readSellerProduct(req.body, null, departments);
    if (result.error) return res.status(400).json({ message: result.error });

    const product = await Product.create({
      ...result.value,
      seller: req.user._id,
      isAdminProduct: false,
      isActive: true,
      approvalStatus: 'pending',
      submittedAt: new Date(),
      approvalNote: '',
      rejectionReason: '',
      saleHistory: result.value.isHotSale
        ? [createProductSaleHistoryEntry(result.value, result.value)]
        : [],
    });
    return res.status(201).json({ message: 'Your product was submitted for administrator approval.', product });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with this name already exists.' });
    return next(error);
  }
};

export const updateSellerProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findOne({ _id: req.params.id, seller: req.user._id }).select('+saleHistory');
    if (!product) return res.status(404).json({ message: 'Your product was not found.' });

    const departments = await getApprovedProductDepartments();
    const result = readSellerProduct(req.body, product, departments);
    if (result.error) return res.status(400).json({ message: result.error });
    if (
      product.isHotSale
      && product.saleEndsAt
      && product.saleEndsAt.getTime() > Date.now()
      && Number(result.value.price) !== Number(product.price)
    ) {
      return res.status(409).json({ message: 'Ask the store administrator to end the scheduled sale before changing this product’s price.' });
    }

    recordProductSaleChange(product, result.value, new Date());
    Object.assign(product, result.value, {
      seller: req.user._id,
      isActive: product.isActive,
      approvalStatus: 'pending',
      submittedAt: new Date(),
      approvalNote: '',
      rejectionReason: '',
    });
    await product.save();
    return res.status(200).json({ message: 'Your product changes were sent for administrator approval.', product });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with this name already exists.' });
    return next(error);
  }
};

export const updateSellerProductVisibility = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ message: 'Choose whether your product should be published.' });
    }

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, seller: req.user._id },
      { isActive: req.body.isActive },
      { new: true, runValidators: true },
    );
    if (!product) return res.status(404).json({ message: 'Your product was not found.' });
    return res.status(200).json({
      message: product.isActive ? 'Your product is published.' : 'Your product is unpublished.',
      product,
    });
  } catch (error) {
    return next(error);
  }
};

export const unpublishSellerProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, seller: req.user._id },
      { isActive: false },
      { new: true, runValidators: true },
    );
    if (!product) return res.status(404).json({ message: 'Your product was not found.' });
    return res.status(200).json({ message: 'Your product is unpublished.' });
  } catch (error) {
    return next(error);
  }
};

export const updateSellerOrderItemStatus = async (req, res, next) => {
  try {
    const { id: orderId, productId } = req.params;
    if (!mongoose.isValidObjectId(orderId) || !mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid order or product ID.' });
    }
    const { status } = req.body || {};
    if (!Object.prototype.hasOwnProperty.call(sellerItemStatusTransitions, status)) {
      return res.status(400).json({ message: 'Choose a valid item fulfilment status.' });
    }

    const order = await Order.findOne({
      _id: orderId,
      'items.seller': req.user._id,
    });
    if (!order) return res.status(404).json({ message: 'Seller order was not found.' });
    if (order.status === 'cancelled') {
      return res.status(409).json({ message: 'A cancelled order cannot be fulfilled.' });
    }
    if (order.status === 'delivered') {
      return res.status(409).json({ message: 'The store has already marked this order delivered.' });
    }
    const sellerItems = order.items.filter((item) => (
      sameId(item.seller, req.user._id) && sameId(item.product, productId)
    ));
    if (!sellerItems.length) return res.status(404).json({ message: 'This product is not part of your order.' });
    const currentStatus = sellerItems[0].fulfillmentStatus || 'pending';
    if (!canAdvanceSellerItemStatus(currentStatus, status)) {
      return res.status(409).json({ message: `This item cannot move from ${currentStatus} to ${status}.` });
    }

    sellerItems.forEach((item) => { item.fulfillmentStatus = status; });
    await order.save();
    return res.status(200).json({
      message: `Your items are now ${status}.`,
      order: sellerOrderResponse(order.toObject(), req.user._id),
    });
  } catch (error) {
    return next(error);
  }
};
