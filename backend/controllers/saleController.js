import mongoose from 'mongoose';
import Product from '../models/Product.js';
import {
  getProductSaleStatus,
  parseProductSaleSchedule,
  recordProductSaleChange,
} from '../services/productSales.js';

const sameCurrentSale = (product, sale) => (
  Number(product.saleDiscountPercent) === Number(sale.discountPercent ?? sale.saleDiscountPercent)
  && new Date(product.saleStartsAt || product.createdAt || 0).getTime() === new Date(sale.startsAt ?? sale.saleStartsAt ?? 0).getTime()
  && new Date(product.saleEndsAt || 0).getTime() === new Date(sale.endsAt ?? sale.saleEndsAt ?? 0).getTime()
);

const toSaleResponse = (product, sale, now = Date.now(), legacy = false) => ({
  _id: sale._id?.toString() || 'current',
  productId: product._id.toString(),
  productName: sale.productName || product.name,
  basePrice: Number(sale.basePrice ?? product.price),
  discountPercent: Number(sale.discountPercent ?? sale.saleDiscountPercent),
  startsAt: sale.startsAt || sale.saleStartsAt || product.createdAt,
  endsAt: sale.endsAt || sale.saleEndsAt,
  createdAt: sale.createdAt || null,
  cancelledAt: sale.cancelledAt || null,
  status: getProductSaleStatus(sale, now),
  legacy,
});

const toCurrentSaleState = (product) => ({
  isHotSale: product.isHotSale === true,
  saleDiscountPercent: product.saleDiscountPercent,
  saleStartsAt: product.saleStartsAt || product.createdAt,
  saleEndsAt: product.saleEndsAt,
});

const clearProductSale = (product) => {
  product.isHotSale = false;
  product.saleDiscountPercent = 0;
  product.saleStartsAt = null;
  product.saleEndsAt = null;
};

export const getAdminProductSales = async (_req, res, next) => {
  try {
    const products = await Product.find({
      $or: [{ 'saleHistory.0': { $exists: true } }, { isHotSale: true }],
    })
      .select('name price createdAt isHotSale saleDiscountPercent saleStartsAt saleEndsAt +saleHistory')
      .lean();
    const now = Date.now();
    const sales = products.flatMap((product) => {
      const history = product.saleHistory || [];
      const entries = history.map((sale) => toSaleResponse(product, sale, now));
      const currentSale = toCurrentSaleState(product);
      const currentSaleStartsAt = new Date(currentSale.saleStartsAt).getTime();
      const currentSaleEndsAt = new Date(currentSale.saleEndsAt).getTime();
      if (
        product.isHotSale
        && Number.isInteger(Number(product.saleDiscountPercent))
        && Number(product.saleDiscountPercent) >= 1
        && Number(product.saleDiscountPercent) <= 100
        && Number.isFinite(currentSaleStartsAt)
        && Number.isFinite(currentSaleEndsAt)
        && currentSaleEndsAt > currentSaleStartsAt
        && !history.some((sale) => !sale.cancelledAt && sameCurrentSale(product, sale))
      ) {
        entries.push(toSaleResponse(product, currentSale, now, true));
      }
      return entries;
    }).sort((left, right) => (
      new Date(right.createdAt || right.startsAt).getTime()
      - new Date(left.createdAt || left.startsAt).getTime()
    ));

    return res.status(200).json(sales);
  } catch (error) {
    return next(error);
  }
};

export const createAdminProductSale = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.body?.productId)) {
      return res.status(400).json({ message: 'Choose a valid product for this sale.' });
    }
    const schedule = parseProductSaleSchedule(req.body);
    if (schedule.error) return res.status(400).json({ message: schedule.error });

    const product = await Product.findById(req.body.productId).select('+saleHistory');
    if (!product || !product.isActive || ['pending', 'rejected'].includes(product.approvalStatus)) {
      return res.status(404).json({ message: 'Choose a product that is currently available.' });
    }

    const now = new Date();
    const currentSale = toCurrentSaleState(product);
    if (
      product.isHotSale
      && ['active', 'scheduled'].includes(getProductSaleStatus(currentSale, now.getTime()))
    ) {
      return res.status(409).json({
        message: 'This product already has an active or scheduled sale. End it before creating another.',
      });
    }

    const nextSale = {
      isHotSale: true,
      saleDiscountPercent: schedule.value.discountPercent,
      saleStartsAt: schedule.value.startsAt,
      saleEndsAt: schedule.value.endsAt,
      name: product.name,
      price: product.price,
    };
    recordProductSaleChange(product, nextSale, now);
    product.isHotSale = true;
    product.saleDiscountPercent = schedule.value.discountPercent;
    product.saleStartsAt = schedule.value.startsAt;
    product.saleEndsAt = schedule.value.endsAt;
    const record = [...product.saleHistory].reverse().find((sale) => (
      !sale.cancelledAt && sameCurrentSale(product, sale)
    ));
    if (!record) return res.status(500).json({ message: 'Sale history record could not be created.' });
    await product.save();

    return res.status(201).json({
      message: `Sale scheduled for ${product.name}.`,
      sale: toSaleResponse(product, record, now.getTime()),
    });
  } catch (error) {
    return next(error);
  }
};

export const cancelAdminProductSale = async (req, res, next) => {
  try {
    const { productId, saleId } = req.params;
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(productId).select('+saleHistory');
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const now = new Date();
    let sale;
    if (saleId === 'current') {
      const currentSale = toCurrentSaleState(product);
      const status = getProductSaleStatus(currentSale, now.getTime());
      if (!product.isHotSale || !['active', 'scheduled'].includes(status)) {
        return res.status(409).json({ message: 'This sale is no longer active or scheduled.' });
      }
      recordProductSaleChange(product, {
        isHotSale: false,
        saleDiscountPercent: 0,
        saleStartsAt: null,
        saleEndsAt: null,
      }, now);
      sale = [...product.saleHistory].reverse().find((entry) => (
        sameCurrentSale(product, entry) && entry.cancelledAt
      ));
      clearProductSale(product);
    } else {
      if (!mongoose.isValidObjectId(saleId)) {
        return res.status(400).json({ message: 'Invalid sale record ID.' });
      }
      sale = product.saleHistory.id(saleId);
      if (!sale) return res.status(404).json({ message: 'Sale record not found.' });
      const status = getProductSaleStatus(sale, now.getTime());
      if (!['active', 'scheduled'].includes(status)) {
        return res.status(409).json({ message: 'Only active or scheduled sales can be ended.' });
      }
      sale.cancelledAt = now;
      if (product.isHotSale && sameCurrentSale(product, sale)) clearProductSale(product);
    }

    if (!sale) return res.status(500).json({ message: 'The sale was ended but its history record could not be loaded.' });
    await product.save();
    return res.status(200).json({
      message: getProductSaleStatus(sale, now.getTime()) === 'cancelled'
        ? `Sale for ${product.name} ended and added to history.`
        : 'Sale ended successfully.',
      sale: toSaleResponse(product, sale, now.getTime()),
      productSale: {
        isHotSale: product.isHotSale,
        saleDiscountPercent: product.saleDiscountPercent,
        saleStartsAt: product.saleStartsAt,
        saleEndsAt: product.saleEndsAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};
