export const getProductPrice = (product, now = Date.now()) => {
  const saleEndsAt = product.saleEndsAt ? new Date(product.saleEndsAt).getTime() : 0;
  const saleStartsAt = product.saleStartsAt ? new Date(product.saleStartsAt).getTime() : 0;
  const discountPercent = Number(product.saleDiscountPercent);
  if (
    !product.isHotSale
    || !Number.isFinite(saleEndsAt)
    || !Number.isFinite(saleStartsAt)
    || saleStartsAt > now
    || saleEndsAt <= now
    || !Number.isFinite(discountPercent)
    || discountPercent <= 0
  ) {
    return product.price;
  }

  return Math.round((product.price * (100 - discountPercent) / 100 + Number.EPSILON) * 100) / 100;
};
