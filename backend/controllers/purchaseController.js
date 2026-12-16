import mongoose from 'mongoose';
import Product from '../models/Product.js';
import SupplierPurchase from '../models/SupplierPurchase.js';

const toCents = (amount) => Math.round((amount + Number.EPSILON) * 100);
const fromCents = (cents) => Math.round(cents) / 100;
const paymentMethods = ['cash', 'bank', 'easypaisa', 'jazzcash', 'other'];

const rollbackStock = async (updates, sellerId = null) => {
  while (updates.length) {
    const { productId, quantity } = updates[updates.length - 1];
    const filter = { _id: productId };
    if (sellerId) filter.seller = sellerId;
    const result = await Product.updateOne(filter, { $inc: { stock: -quantity } });
    if (result.modifiedCount !== 1) {
      throw new Error(`Supplier purchase inventory rollback was incomplete for product ${productId}.`);
    }
    updates.pop();
  }
};

const normalizeItems = (items) => {
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    return { error: 'Add between 1 and 100 products to this purchase.' };
  }
  const groupedItems = new Map();
  for (const item of items) {
    const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
    const quantity = Number(item?.quantity);
    const unitCost = Number(item?.unitCost);
    if (!mongoose.isValidObjectId(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100000
      || !Number.isFinite(unitCost) || unitCost < 0 || unitCost > 100000000) {
      return { error: 'Each purchase line needs a valid product, whole quantity, and non-negative unit cost.' };
    }
    const existing = groupedItems.get(productId) || { productId, quantity: 0, unitCost };
    if (existing.unitCost !== unitCost) {
      return { error: 'Use one unit cost per product in each supplier purchase.' };
    }
    existing.quantity += quantity;
    if (existing.quantity > 100000) {
      return { error: 'Combined quantity per product cannot exceed 100,000 units.' };
    }
    groupedItems.set(productId, existing);
  }
  return { value: [...groupedItems.values()] };
};

const serializePurchase = (purchase) => ({
  ...purchase,
  balanceDue: fromCents(toCents(purchase.total) - toCents(purchase.amountPaid)),
});

export const getSupplierPurchases = async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { seller: req.user._id };
    const productId = req.query?.productId;
    if (productId !== undefined) {
      if (typeof productId !== 'string' || !mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ message: 'Invalid product ID.' });
      }
      filter['items.product'] = productId;
    }
    const purchases = await SupplierPurchase.find(filter)
      .sort({ purchasedAt: -1, createdAt: -1 })
      .populate('items.product', 'name slug')
      .populate('seller', 'name email accountCode')
      .lean();
    return res.status(200).json(purchases.map(serializePurchase));
  } catch (error) {
    return next(error);
  }
};

export const createSupplierPurchase = async (req, res, next) => {
  const appliedStockUpdates = [];
  const sellerId = req.user.role === 'admin' ? null : req.user._id;
  try {
    const body = req.body || {};
    const supplierName = typeof body.supplierName === 'string' ? body.supplierName.trim() : '';
    const supplierEmail = typeof body.supplierEmail === 'string' ? body.supplierEmail.trim().toLowerCase() : '';
    const supplierPhone = typeof body.supplierPhone === 'string' ? body.supplierPhone.trim() : '';
    const invoiceNumber = typeof body.invoiceNumber === 'string' ? body.invoiceNumber.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const purchasedAt = body.purchasedAt ? new Date(body.purchasedAt) : null;
    const amountPaid = Number(body.amountPaid || 0);
    const paymentMethod = body.paymentMethod || 'cash';
    const paymentReference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
    const itemsResult = normalizeItems(body.items);
    if (itemsResult.error) return res.status(400).json({ message: itemsResult.error });
    if (!supplierName || supplierName.length > 120) {
      return res.status(400).json({ message: 'Enter the supplier or company name (up to 120 characters).' });
    }
    if (supplierEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supplierEmail)) {
      return res.status(400).json({ message: 'Enter a valid supplier email address.' });
    }
    if (supplierPhone.length > 30 || invoiceNumber.length > 80 || notes.length > 1000 || paymentReference.length > 100) {
      return res.status(400).json({ message: 'Supplier phone, invoice, notes, or payment reference is too long.' });
    }
    if (!paymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Choose a valid initial payment method.' });
    }
    if (!purchasedAt || !Number.isFinite(purchasedAt.getTime())) {
      return res.status(400).json({ message: 'Enter a valid purchase date.' });
    }
    const productIds = itemsResult.value.map(({ productId }) => productId);
    const productFilter = { _id: { $in: productIds } };
    if (sellerId) productFilter.seller = sellerId;
    const products = await Product.find(productFilter).select('name').lean();
    if (products.length !== productIds.length) {
      return res.status(404).json({ message: 'One or more selected products could not be found.' });
    }
    const productById = new Map(products.map((product) => [product._id.toString(), product]));
    const purchaseItems = itemsResult.value.map((item) => ({
      product: item.productId,
      productName: productById.get(item.productId).name,
      quantity: item.quantity,
      unitCost: fromCents(toCents(item.unitCost)),
      lineTotal: fromCents(toCents(item.unitCost) * item.quantity),
    }));
    const totalCents = purchaseItems.reduce((sum, item) => sum + toCents(item.lineTotal), 0);
    if (!Number.isSafeInteger(totalCents)) {
      return res.status(400).json({ message: 'Purchase total is too large to record safely.' });
    }
    const amountPaidCents = Number.isFinite(amountPaid) ? toCents(amountPaid) : -1;
    if (amountPaidCents < 0 || amountPaidCents > totalCents) {
      return res.status(400).json({ message: 'Amount paid must be between zero and the purchase total.' });
    }

    for (const { productId, quantity } of itemsResult.value) {
      const stockFilter = { _id: productId };
      if (sellerId) stockFilter.seller = sellerId;
      const stockResult = await Product.updateOne(stockFilter, { $inc: { stock: quantity } });
      if (stockResult.modifiedCount !== 1) {
        await rollbackStock(appliedStockUpdates, sellerId);
        appliedStockUpdates.length = 0;
        return res.status(409).json({ message: 'Inventory changed while saving. Refresh products and try again.' });
      }
      appliedStockUpdates.push({ productId, quantity });
    }

    const payments = amountPaidCents > 0
      ? [{ amount: fromCents(amountPaidCents), paidAt: new Date(), method: paymentMethod, reference: paymentReference }]
      : [];
    const purchase = await SupplierPurchase.create({
      seller: sellerId,
      supplierName,
      supplierPhone,
      supplierEmail,
      invoiceNumber,
      purchasedAt,
      items: purchaseItems,
      total: fromCents(totalCents),
      amountPaid: fromCents(amountPaidCents),
      payments,
      notes,
    });
    appliedStockUpdates.length = 0;
    return res.status(201).json({
      message: `Purchase recorded; ${purchaseItems.reduce((sum, item) => sum + item.quantity, 0)} units added to inventory.`,
      purchase: serializePurchase(purchase.toObject()),
    });
  } catch (error) {
    if (appliedStockUpdates.length) {
      try {
        await rollbackStock(appliedStockUpdates, sellerId);
      } catch (rollbackError) {
        console.error('Unable to roll back supplier purchase inventory:', rollbackError);
      }
    }
    return next(error);
  }
};

export const addSupplierPayment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid purchase ID.' });
    }
    const amount = Number(req.body?.amount);
    const amountCents = Number.isFinite(amount) ? toCents(amount) : 0;
    if (amountCents < 1) return res.status(400).json({ message: 'Enter a payment amount greater than zero.' });
    const method = req.body?.method || 'cash';
    if (!['cash', 'bank', 'easypaisa', 'jazzcash', 'other'].includes(method)) {
      return res.status(400).json({ message: 'Choose a valid payment method.' });
    }
    const purchaseFilter = { _id: req.params.id };
    if (req.user.role !== 'admin') purchaseFilter.seller = req.user._id;
    const purchase = await SupplierPurchase.findOne(purchaseFilter).lean();
    if (!purchase) return res.status(404).json({ message: 'Supplier purchase not found.' });
    const nextAmountPaidCents = toCents(purchase.amountPaid) + amountCents;
    if (nextAmountPaidCents > toCents(purchase.total)) {
      return res.status(400).json({ message: 'Payment cannot exceed the remaining balance.' });
    }
    const updateFilter = { _id: purchase._id, amountPaid: purchase.amountPaid };
    if (req.user.role !== 'admin') updateFilter.seller = req.user._id;
    const updatedPurchase = await SupplierPurchase.findOneAndUpdate(
      updateFilter,
      {
        $inc: { amountPaid: fromCents(amountCents) },
        $push: {
          payments: {
            amount: fromCents(amountCents),
            paidAt: new Date(),
            method,
            reference: typeof req.body?.reference === 'string' ? req.body.reference.trim().slice(0, 100) : '',
          },
        },
      },
      { new: true, runValidators: true },
    ).lean();
    if (!updatedPurchase) return res.status(409).json({ message: 'This purchase was updated. Refresh and try again.' });
    return res.status(200).json({
      message: 'Supplier payment recorded.',
      purchase: serializePurchase(updatedPurchase),
    });
  } catch (error) {
    return next(error);
  }
};
