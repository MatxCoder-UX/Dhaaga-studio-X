const asTimestamp = (value) => {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
};

const isValidSale = (sale) => (
  sale.isHotSale === true
  && Number.isInteger(Number(sale.saleDiscountPercent))
  && Number(sale.saleDiscountPercent) >= 1
  && Number(sale.saleDiscountPercent) <= 100
  && Number.isFinite(asTimestamp(sale.saleStartsAt))
  && Number.isFinite(asTimestamp(sale.saleEndsAt))
  && asTimestamp(sale.saleEndsAt) > asTimestamp(sale.saleStartsAt)
);

const sameSale = (left, right) => (
  Number(left.discountPercent ?? left.saleDiscountPercent) === Number(right.discountPercent ?? right.saleDiscountPercent)
  && asTimestamp(left.startsAt ?? left.saleStartsAt) === asTimestamp(right.startsAt ?? right.saleStartsAt)
  && asTimestamp(left.endsAt ?? left.saleEndsAt) === asTimestamp(right.endsAt ?? right.saleEndsAt)
);

const addSaleHistoryEntry = (product, sale, now, cancelledAt = null) => {
  if (!product.saleHistory) product.saleHistory = [];
  const existing = product.saleHistory.find((entry) => sameSale(entry, sale) && !entry.cancelledAt);
  if (existing) {
    if (cancelledAt) existing.cancelledAt = cancelledAt;
    return existing;
  }

  const entry = {
    productName: sale.productName || sale.name || product.name,
    basePrice: Number(sale.basePrice ?? sale.price ?? product.price),
    discountPercent: Number(sale.saleDiscountPercent ?? sale.discountPercent),
    startsAt: sale.saleStartsAt ?? sale.startsAt ?? product.createdAt ?? now,
    endsAt: sale.saleEndsAt ?? sale.endsAt,
    createdAt: now,
    cancelledAt,
  };
  product.saleHistory.push(entry);
  return product.saleHistory[product.saleHistory.length - 1];
};

export const parseProductSaleSchedule = (body = {}, now = Date.now()) => {
  const discountPercent = Number(body.discountPercent);
  const startsAt = typeof body.startsAt === 'string' ? new Date(body.startsAt) : null;
  const endsAt = typeof body.endsAt === 'string' ? new Date(body.endsAt) : null;

  if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
    return { error: 'Sale discount must be a whole percentage from 1 to 100.' };
  }
  if (!startsAt || !Number.isFinite(startsAt.getTime()) || !endsAt || !Number.isFinite(endsAt.getTime())) {
    return { error: 'Choose a valid sale start and end date and time.' };
  }
  if (endsAt <= startsAt) {
    return { error: 'Sale end date and time must be after the start.' };
  }
  if (endsAt.getTime() <= now) {
    return { error: 'Sale end date and time must be in the future.' };
  }

  return { value: { discountPercent, startsAt, endsAt } };
};

export const getProductSaleStatus = (sale, now = Date.now()) => {
  if (sale.cancelledAt) return 'cancelled';
  const startsAt = asTimestamp(sale.startsAt ?? sale.saleStartsAt);
  const endsAt = asTimestamp(sale.endsAt ?? sale.saleEndsAt);
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) return 'ended';
  if (endsAt <= now) return 'ended';
  return startsAt > now ? 'scheduled' : 'active';
};

export const createProductSaleHistoryEntry = (product, sale, now = new Date()) => ({
  productName: sale.name || product.name,
  basePrice: Number(sale.price ?? product.price),
  discountPercent: Number(sale.saleDiscountPercent),
  startsAt: sale.saleStartsAt,
  endsAt: sale.saleEndsAt,
  createdAt: now,
  cancelledAt: null,
});

export const recordProductSaleChange = (product, nextSale, now = new Date()) => {
  const previousSale = {
    isHotSale: product.isHotSale === true,
    saleDiscountPercent: product.saleDiscountPercent,
    saleStartsAt: product.saleStartsAt,
    saleEndsAt: product.saleEndsAt,
    productName: product.name,
    basePrice: product.price,
  };
  const normalizedNextSale = {
    ...nextSale,
    productName: nextSale.name || product.name,
    basePrice: nextSale.price ?? product.price,
  };

  if (
    previousSale.isHotSale === (normalizedNextSale.isHotSale === true)
    && Number(previousSale.saleDiscountPercent || 0) === Number(normalizedNextSale.saleDiscountPercent || 0)
    && asTimestamp(previousSale.saleStartsAt) === asTimestamp(normalizedNextSale.saleStartsAt)
    && asTimestamp(previousSale.saleEndsAt) === asTimestamp(normalizedNextSale.saleEndsAt)
  ) return;

  if (isValidSale(previousSale)) {
    const cancelledAt = asTimestamp(previousSale.saleEndsAt) > now.getTime() ? now : null;
    addSaleHistoryEntry(product, previousSale, now, cancelledAt);
  }
  if (isValidSale(normalizedNextSale)) {
    addSaleHistoryEntry(product, normalizedNextSale, now);
  }
};
