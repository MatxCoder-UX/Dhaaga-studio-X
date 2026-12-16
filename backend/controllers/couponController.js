import mongoose from 'mongoose';
import Coupon from '../models/Coupon.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { findUsableCoupon, normalizeCouponCode } from '../services/couponService.js';

const isValidCouponCode = (code) => /^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(code);

export const parseCouponDetails = async (body = {}, sellerId = null) => {
  const code = normalizeCouponCode(body.code);
  const discountPercent = Number(body.discountPercent);
  const rawExpiresAt = body.expiresAt;
  const requestedProductIds = body.productIds == null ? [] : body.productIds;
  let expiresAt = null;

  if (!isValidCouponCode(code)) {
    return { error: 'Coupon code must be 3 to 24 letters, numbers, hyphens, or underscores.' };
  }
  if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
    return { error: 'Coupon discount must be a whole percentage from 1 to 100.' };
  }
  if (
    !Array.isArray(requestedProductIds)
    || requestedProductIds.some((productId) => !mongoose.isValidObjectId(productId))
  ) {
    return { error: 'Choose valid products for this coupon.' };
  }
  const productIds = [...new Set(requestedProductIds.map((productId) => productId.toString()))];
  if (sellerId && !productIds.length) {
    return { error: 'Select at least one of your published products for this coupon.' };
  }
  if (productIds.length) {
    const activeProductCount = await Product.countDocuments({
      _id: { $in: productIds },
      isActive: true,
      ...(sellerId ? { seller: sellerId } : {}),
      ...(sellerId ? { approvalStatus: { $nin: ['pending', 'rejected'] } } : {}),
    });
    if (activeProductCount !== productIds.length) {
      return {
        error: sellerId
          ? 'Coupons can only target your own products that are currently published.'
          : 'Coupons can only target products that are currently active.',
      };
    }
  }
  if (rawExpiresAt !== '' && rawExpiresAt != null) {
    if (typeof rawExpiresAt !== 'string' || !Number.isFinite(Date.parse(rawExpiresAt))) {
      return { error: 'Enter a valid coupon expiry date and time.' };
    }
    expiresAt = new Date(rawExpiresAt);
    if (expiresAt <= new Date()) {
      return { error: 'Coupon expiry must be in the future.' };
    }
  }

  return { value: { code, discountPercent, productIds, seller: sellerId, expiresAt } };
};

export const getActiveCoupons = async (_req, res, next) => {
  try {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .select('code discountPercent productIds')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json(coupons);
  } catch (error) {
    return next(error);
  }
};

export const validateCoupon = async (req, res, next) => {
  try {
    const productIds = req.body?.productIds == null ? [] : req.body.productIds;
    if (
      !Array.isArray(productIds)
      || productIds.some((productId) => !mongoose.isValidObjectId(productId))
    ) {
      return res.status(400).json({ message: 'Choose valid products before applying this coupon.' });
    }
    const result = await findUsableCoupon(req.body?.code, new Date(), productIds);
    if (result.error) return res.status(400).json({ message: result.error });
    return res.status(200).json({
      message: `Coupon applied: ${result.coupon.discountPercent}% off.`,
      coupon: {
        code: result.coupon.code,
        discountPercent: result.coupon.discountPercent,
        productIds: result.coupon.productIds || [],
        expiresAt: result.coupon.expiresAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminCoupons = async (_req, res, next) => {
  try {
    const [coupons, redemptions] = await Promise.all([
      Coupon.find().sort({ createdAt: -1 }).lean(),
      Order.aggregate([
        {
          $match: {
            couponCode: { $type: 'string', $ne: '' },
            status: { $ne: 'cancelled' },
          },
        },
        {
          $group: {
            _id: {
              code: '$couponCode',
              currency: { $ifNull: ['$currency', 'USD'] },
            },
            usageCount: { $sum: 1 },
            customerIds: { $addToSet: '$user' },
            totalRelief: { $sum: { $ifNull: ['$couponDiscount', 0] } },
          },
        },
      ]),
    ]);

    const usageByCode = new Map();
    redemptions.forEach(({ _id, usageCount, customerIds, totalRelief }) => {
      const stats = usageByCode.get(_id.code) || {
        usageCount: 0,
        customerIds: new Set(),
        reliefByCurrency: {},
      };
      stats.usageCount += usageCount;
      customerIds.forEach((customerId) => stats.customerIds.add(String(customerId)));
      stats.reliefByCurrency[_id.currency] = (stats.reliefByCurrency[_id.currency] || 0) + totalRelief;
      usageByCode.set(_id.code, stats);
    });

    return res.status(200).json(coupons.map((coupon) => {
      const stats = usageByCode.get(coupon.code);
      return {
        ...coupon,
        usageCount: stats?.usageCount || 0,
        uniqueCustomerCount: stats?.customerIds.size || 0,
        reliefByCurrency: stats?.reliefByCurrency || { PKR: 0 },
      };
    }));
  } catch (error) {
    return next(error);
  }
};

export const createAdminCoupon = async (req, res, next) => {
  try {
    const result = await parseCouponDetails(req.body || {});
    if (result.error) return res.status(400).json({ message: result.error });
    const coupon = await Coupon.create(result.value);
    return res.status(201).json({ message: 'Coupon created successfully.', coupon });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That coupon code already exists.' });
    return next(error);
  }
};

export const updateAdminCoupon = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid coupon ID.' });
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ message: 'Coupon status must be active or inactive.' });
    }
    const coupon = await Coupon.findByIdAndUpdate(
      req.params.id,
      { isActive: req.body.isActive },
      { new: true, runValidators: true },
    );
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
    return res.status(200).json({
      message: `Coupon ${coupon.isActive ? 'activated' : 'deactivated'} successfully.`,
      coupon,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteAdminCoupon = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid coupon ID.' });
    }
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
    return res.status(200).json({ message: 'Coupon deleted successfully.' });
  } catch (error) {
    return next(error);
  }
};

export const createSellerCoupon = async (req, res, next) => {
  try {
    const result = await parseCouponDetails(req.body || {}, req.user._id);
    if (result.error) return res.status(400).json({ message: result.error });
    const coupon = await Coupon.create(result.value);
    return res.status(201).json({ message: 'Your product coupon has been created.', coupon });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That coupon code already exists.' });
    return next(error);
  }
};

export const updateSellerCoupon = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid coupon ID.' });
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ message: 'Coupon status must be active or inactive.' });
    }
    const coupon = await Coupon.findOneAndUpdate(
      { _id: req.params.id, seller: req.user._id },
      { isActive: req.body.isActive },
      { new: true, runValidators: true },
    );
    if (!coupon) return res.status(404).json({ message: 'Your coupon was not found.' });
    return res.status(200).json({
      message: `Your coupon was ${coupon.isActive ? 'activated' : 'deactivated'}.`,
      coupon,
    });
  } catch (error) {
    return next(error);
  }
};
