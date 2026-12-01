import Coupon from '../models/Coupon.js';

export const normalizeCouponCode = (code) =>
  typeof code === 'string' ? code.trim().toUpperCase() : '';

export const findUsableCoupon = async (code, now = new Date(), requestedProductIds = []) => {
  const normalizedCode = normalizeCouponCode(code);
  if (!normalizedCode) return { error: 'Enter a coupon code.' };

  const coupon = await Coupon.findOne({ code: normalizedCode }).lean();
  if (!coupon || !coupon.isActive || (coupon.expiresAt && coupon.expiresAt <= now)) {
    return { error: 'This coupon code is invalid or expired.' };
  }
  if (
    coupon.productIds?.length
    && !requestedProductIds.some((productId) =>
      coupon.productIds.some((eligibleId) => eligibleId.toString() === productId.toString()))
  ) {
    return { error: 'This coupon does not apply to the selected products.' };
  }

  return { coupon };
};

export const calculateCouponDiscount = (subtotal, discountPercent) =>
  Math.round((subtotal * discountPercent / 100 + Number.EPSILON) * 100) / 100;
