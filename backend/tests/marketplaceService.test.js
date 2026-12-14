import assert from 'node:assert/strict';
import test from 'node:test';
import Order from '../models/Order.js';
import {
  canAdvanceSellerItemStatus,
  createSellerSettlementSnapshots,
} from '../services/marketplaceService.js';

test('allocates a coupon discount across eligible order lines in cents', () => {
  const items = [
    { product: 'a-product', seller: 'seller-a', price: 19.99, quantity: 1 },
    { product: 'b-product', seller: 'seller-b', price: 19.99, quantity: 1 },
    { product: 'store-product', seller: null, price: 10, quantity: 1 },
  ];

  const settlements = createSellerSettlementSnapshots(items, { couponDiscount: 1 });
  const sellerA = settlements.find(({ seller }) => seller === 'seller-a');
  const sellerB = settlements.find(({ seller }) => seller === 'seller-b');

  assert.equal(settlements.length, 2);
  assert.equal(sellerA.discountAmount + sellerB.discountAmount, 0.8);
  assert.equal(sellerA.commissionPercent, 5);
  assert.equal(sellerA.commissionAmount, 0.98);
  assert.equal(sellerA.payoutAmount, 18.61);
  assert.equal(sellerA.grossAmount - sellerA.discountAmount, sellerA.commissionAmount + sellerA.payoutAmount);
});

test('applies targeted coupon discounts only to eligible products', () => {
  const settlements = createSellerSettlementSnapshots([
    { product: 'eligible', seller: 'seller-a', price: 20, quantity: 1 },
    { product: 'not-eligible', seller: 'seller-b', price: 30, quantity: 1 },
  ], {
    couponProductIds: ['eligible'],
    couponDiscount: 2,
  });

  assert.equal(settlements.find(({ seller }) => seller === 'seller-a').discountAmount, 2);
  assert.equal(settlements.find(({ seller }) => seller === 'seller-b').discountAmount, 0);
});

test('allows seller fulfilment to advance only one step at a time', () => {
  assert.equal(canAdvanceSellerItemStatus('pending', 'confirmed'), true);
  assert.equal(canAdvanceSellerItemStatus('confirmed', 'delivered'), false);
  assert.equal(canAdvanceSellerItemStatus('delivered', 'shipped'), false);
});

test('validates seller ownership and pending settlement snapshots in orders', () => {
  const order = new Order({
    orderNumber: 'DS-TEST-1',
    user: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    items: [{
      product: 'cccccccccccccccccccccccc',
      seller: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      name: 'Test product',
      imageUrl: 'https://example.test/product.webp',
      price: 100,
      quantity: 1,
    }],
    sellerSettlements: [{
      seller: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      grossAmount: 100,
      discountAmount: 0,
      commissionPercent: 5,
      commissionAmount: 5,
      payoutAmount: 95,
    }],
    shippingAddress: {
      fullName: 'Test customer',
      phone: '03001234567',
      address: '1 Test Road',
      city: 'Lahore',
      postalCode: '54000',
    },
    subtotal: 100,
    shippingFee: 0,
    total: 100,
  });

  assert.equal(order.validateSync(), undefined);
  assert.equal(order.items[0].fulfillmentStatus, 'pending');
  assert.equal(order.sellerSettlements[0].status, 'pending');
});
