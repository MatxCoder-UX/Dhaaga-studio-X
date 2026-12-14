export const SELLER_COMMISSION_PERCENT = 5;

const moneyToCents = (amount) => Math.round((amount + Number.EPSILON) * 100);
const centsToMoney = (cents) => cents / 100;

export const createSellerSettlementSnapshots = (
  items,
  { couponProductIds = [], couponDiscount = 0 } = {},
) => {
  const eligibleProductIds = new Set(couponProductIds.map((id) => id.toString()));
  const eligibleItems = items.filter((item) => (
    couponDiscount > 0
    && (!eligibleProductIds.size || eligibleProductIds.has(item.product.toString()))
  ));
  const eligibleGrossCents = eligibleItems.reduce(
    (total, item) => total + moneyToCents(item.price * item.quantity),
    0,
  );
  const discountCents = moneyToCents(couponDiscount);
  const discountAllocations = new Map();

  if (eligibleGrossCents > 0 && discountCents > 0) {
    const shares = eligibleItems.map((item) => {
      const lineCents = moneyToCents(item.price * item.quantity);
      const exactShare = discountCents * lineCents / eligibleGrossCents;
      const allocatedCents = Math.floor(exactShare);
      return { item, allocatedCents, remainder: exactShare - allocatedCents };
    });
    let remainingCents = discountCents - shares.reduce(
      (total, share) => total + share.allocatedCents,
      0,
    );
    shares.sort((left, right) => right.remainder - left.remainder);
    for (let index = 0; remainingCents > 0; index += 1, remainingCents -= 1) {
      shares[index % shares.length].allocatedCents += 1;
    }
    shares.forEach(({ item, allocatedCents }) => {
      discountAllocations.set(item, allocatedCents);
    });
  }

  const sellerTotals = new Map();
  items.forEach((item) => {
    if (!item.seller) return;
    const sellerId = item.seller.toString();
    const totals = sellerTotals.get(sellerId) || { grossCents: 0, discountCents: 0 };
    totals.grossCents += moneyToCents(item.price * item.quantity);
    totals.discountCents += discountAllocations.get(item) || 0;
    sellerTotals.set(sellerId, totals);
  });

  return [...sellerTotals.entries()].map(([seller, totals]) => {
    const netCents = Math.max(0, totals.grossCents - totals.discountCents);
    const commissionCents = Math.round(netCents * SELLER_COMMISSION_PERCENT / 100);
    return {
      seller,
      grossAmount: centsToMoney(totals.grossCents),
      discountAmount: centsToMoney(totals.discountCents),
      commissionPercent: SELLER_COMMISSION_PERCENT,
      commissionAmount: centsToMoney(commissionCents),
      payoutAmount: centsToMoney(netCents - commissionCents),
    };
  });
};

export const sellerItemStatusTransitions = {
  pending: ['confirmed'],
  confirmed: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
};

export const canAdvanceSellerItemStatus = (currentStatus, nextStatus) => (
  sellerItemStatusTransitions[currentStatus]?.includes(nextStatus) || false
);
