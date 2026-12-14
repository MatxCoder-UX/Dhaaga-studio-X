import mongoose from 'mongoose';
import Order from '../models/Order.js';

const settlementMethods = ['bank_transfer', 'easypaisa', 'jazzcash', 'cash', 'other'];
const sameId = (left, right) => left?.toString() === right?.toString();

export const getMarketplaceSettlements = async (_req, res, next) => {
  try {
    const orders = await Order.find({ 'sellerSettlements.0': { $exists: true } })
      .select('orderNumber sellerSettlements items paymentStatus status currency createdAt')
      .populate('sellerSettlements.seller', 'name email')
      .populate('sellerSettlements.settledBy', 'name')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();

    const settlements = orders.flatMap((order) => order.sellerSettlements.map((settlement) => {
      const sellerId = settlement.seller?._id || settlement.seller;
      const sellerItems = order.items.filter((item) => sameId(item.seller, sellerId));
      const allItemsDelivered = sellerItems.length > 0
        && (order.status === 'delivered'
          || sellerItems.every((item) => item.fulfillmentStatus === 'delivered'));
      const canSettle = settlement.status === 'pending'
        && order.paymentStatus === 'paid'
        && order.status !== 'cancelled'
        && allItemsDelivered;
      const blockReason = settlement.status === 'settled'
        ? 'Already settled'
        : order.status === 'cancelled'
          ? 'Order cancelled'
          : order.paymentStatus !== 'paid'
            ? 'Waiting for confirmed payment'
            : !allItemsDelivered
              ? 'Waiting for seller items to be delivered'
              : '';

      return {
        orderId: order._id,
        orderNumber: order.orderNumber,
        orderCreatedAt: order.createdAt,
        orderStatus: order.status,
        paymentStatus: order.paymentStatus,
        currency: order.currency,
        sellerId,
        sellerName: settlement.seller?.name || 'Seller account unavailable',
        sellerEmail: settlement.seller?.email || '',
        products: sellerItems.map(({ name, quantity, fulfillmentStatus }) => ({
          name,
          quantity,
          fulfillmentStatus: fulfillmentStatus || 'pending',
        })),
        grossAmount: settlement.grossAmount,
        discountAmount: settlement.discountAmount,
        commissionPercent: settlement.commissionPercent,
        commissionAmount: settlement.commissionAmount,
        payoutAmount: settlement.payoutAmount,
        status: settlement.status,
        settledAt: settlement.settledAt,
        settledBy: settlement.settledBy?.name || '',
        paymentMethod: settlement.paymentMethod || '',
        paymentReference: settlement.paymentReference || '',
        notes: settlement.notes || '',
        canSettle,
        blockReason,
      };
    }));

    return res.status(200).json(settlements);
  } catch (error) {
    return next(error);
  }
};

export const settleMarketplaceOrder = async (req, res, next) => {
  try {
    const { id: orderId, sellerId } = req.params;
    if (!mongoose.isValidObjectId(orderId) || !mongoose.isValidObjectId(sellerId)) {
      return res.status(400).json({ message: 'Invalid order or seller ID.' });
    }

    const body = req.body || {};
    const { paymentMethod, paymentReference = '', notes = '' } = body;
    if (!settlementMethods.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Choose a valid manual settlement method.' });
    }
    if (typeof paymentReference !== 'string' || paymentReference.trim().length > 80) {
      return res.status(400).json({ message: 'Enter a settlement reference up to 80 characters.' });
    }
    if (typeof notes !== 'string' || notes.trim().length > 500) {
      return res.status(400).json({ message: 'Enter settlement notes up to 500 characters.' });
    }

    const order = await Order.findById(orderId).select('status paymentStatus items');
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    const settlement = await Order.findOne({
      _id: orderId,
      sellerSettlements: { $elemMatch: { seller: sellerId, status: 'pending' } },
    }).select('sellerSettlements');
    const sellerItems = order.items.filter((item) => sameId(item.seller, sellerId));

    if (!settlement || !sellerItems.length) {
      return res.status(404).json({ message: 'Pending settlement was not found for this seller.' });
    }
    if (order.status === 'cancelled') {
      return res.status(409).json({ message: 'Cancelled orders cannot be settled.' });
    }
    if (order.paymentStatus !== 'paid') {
      return res.status(409).json({ message: 'Confirm the customer payment before settling the seller.' });
    }
    if (order.status !== 'delivered'
      && !sellerItems.every((item) => item.fulfillmentStatus === 'delivered')) {
      return res.status(409).json({ message: 'All of this seller’s order items must be delivered before settlement.' });
    }

    const settledAt = new Date();
    const result = await Order.updateOne(
      {
        _id: orderId,
        paymentStatus: 'paid',
        status: { $ne: 'cancelled' },
        sellerSettlements: { $elemMatch: { seller: sellerId, status: 'pending' } },
      },
      {
        $set: {
          'sellerSettlements.$[entry].status': 'settled',
          'sellerSettlements.$[entry].settledAt': settledAt,
          'sellerSettlements.$[entry].settledBy': req.user._id,
          'sellerSettlements.$[entry].paymentMethod': paymentMethod,
          'sellerSettlements.$[entry].paymentReference': paymentReference.trim(),
          'sellerSettlements.$[entry].notes': notes.trim(),
        },
      },
      {
        arrayFilters: [{ 'entry.seller': sellerId, 'entry.status': 'pending' }],
        runValidators: true,
      },
    );
    if (result.modifiedCount !== 1) {
      return res.status(409).json({ message: 'Settlement status changed. Refresh and try again.' });
    }

    return res.status(200).json({ message: 'Manual seller settlement recorded.', settledAt });
  } catch (error) {
    return next(error);
  }
};
