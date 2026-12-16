import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { createSupplierPurchase, getSupplierPurchases } from '../controllers/purchaseController.js';
import Product from '../models/Product.js';
import SupplierPurchase from '../models/SupplierPurchase.js';
import { requireSeller } from '../middleware/auth.js';

const makeResponse = () => ({
  statusCode: 0,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('seller-only middleware rejects customers and allows seller accounts', () => {
  const deniedResponse = makeResponse();
  let deniedNext = false;
  requireSeller({ user: { role: 'user', accountType: 'customer' } }, deniedResponse, () => {
    deniedNext = true;
  });
  assert.equal(deniedResponse.statusCode, 403);
  assert.equal(deniedNext, false);

  const allowedResponse = makeResponse();
  let allowedNext = false;
  requireSeller({ user: { role: 'user', accountType: 'seller' } }, allowedResponse, () => {
    allowedNext = true;
  });
  assert.equal(allowedNext, true);
});

test('seller purchase history is scoped to the authenticated seller', async () => {
  const sellerId = new mongoose.Types.ObjectId();
  const originalFind = SupplierPurchase.find;
  let receivedFilter;
  const query = {
    sort() { return this; },
    populate() { return this; },
    async lean() { return []; },
  };
  SupplierPurchase.find = (filter) => {
    receivedFilter = filter;
    return query;
  };

  try {
    const response = makeResponse();
    await getSupplierPurchases({ user: { _id: sellerId, role: 'user' } }, response, (error) => {
      throw error;
    });
    assert.deepEqual(receivedFilter, { seller: sellerId });
    assert.deepEqual(response.body, []);
  } finally {
    SupplierPurchase.find = originalFind;
  }
});

test('seller stock purchases cannot reference products owned by another account', async () => {
  const sellerId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  const originalFind = Product.find;
  let receivedFilter;
  Product.find = (filter) => {
    receivedFilter = filter;
    return {
      select() {
        return { lean: async () => [] };
      },
    };
  };

  try {
    const response = makeResponse();
    await createSupplierPurchase({
      user: { _id: sellerId, role: 'user' },
      body: {
        supplierName: 'Textile supplier',
        purchasedAt: new Date().toISOString(),
        amountPaid: 0,
        items: [{ productId: productId.toString(), quantity: 2, unitCost: 100 }],
      },
    }, response, (error) => {
      throw error;
    });
    assert.equal(response.statusCode, 404);
    assert.equal(receivedFilter.seller.toString(), sellerId.toString());
    assert.deepEqual(receivedFilter._id.$in, [productId.toString()]);
  } finally {
    Product.find = originalFind;
  }
});
