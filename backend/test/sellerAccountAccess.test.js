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

test('admin supplier purchases can be filtered by product', async () => {
  const productId = new mongoose.Types.ObjectId();
  const originalFind = SupplierPurchase.find;
  let receivedFilter;
  SupplierPurchase.find = (filter) => {
    receivedFilter = filter;
    return {
      sort() { return this; },
      populate() { return this; },
      async lean() { return []; },
    };
  };

  try {
    const response = makeResponse();
    await getSupplierPurchases({
      user: { role: 'admin' },
      query: { productId: productId.toString() },
    }, response, (error) => {
      throw error;
    });
    assert.deepEqual(receivedFilter, { 'items.product': productId.toString() });
    assert.deepEqual(response.body, []);
  } finally {
    SupplierPurchase.find = originalFind;
  }
});

test('supplier purchase product filter rejects invalid IDs', async () => {
  const originalFind = SupplierPurchase.find;
  let findCalled = false;
  SupplierPurchase.find = () => {
    findCalled = true;
    throw new Error('Supplier purchases should not be queried for an invalid product ID.');
  };

  try {
    const response = makeResponse();
    await getSupplierPurchases({
      user: { role: 'admin' },
      query: { productId: 'not-an-object-id' },
    }, response, (error) => {
      throw error;
    });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.body, { message: 'Invalid product ID.' });
    assert.equal(findCalled, false);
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
