import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAgentResponseLanguageInstruction,
  generateAgentSpeech,
  safeAction,
  transcribeAgentSpeech,
} from '../controllers/aiController.js';
import Order from '../models/Order.js';

const departments = [{
  slug: 'menswear',
  name: 'Menswear',
  subcategories: [{ slug: 'shirts', name: 'Shirts' }],
}];

test('agent language preferences provide a safe Gemini instruction or auto-detect mode', () => {
  assert.match(getAgentResponseLanguageInstruction('roman-urdu'), /Roman Urdu using Latin letters/);
  assert.match(getAgentResponseLanguageInstruction('ur-PK'), /Urdu using Urdu script/);
  assert.equal(getAgentResponseLanguageInstruction('auto'), '');
  assert.equal(getAgentResponseLanguageInstruction('unsupported'), null);
});

test('agent speech endpoint rejects unsupported Gemini voices before generation', async () => {
  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await generateAgentSpeech({
    body: { text: 'Hello there.', voice: 'Browser Voice', language: 'en-US' },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, 'Choose a supported Gemini voice.');
});

test('agent transcription endpoint rejects empty and unsupported audio before Gemini', async () => {
  const createResponse = () => ({
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });

  const emptyResponse = createResponse();
  await transcribeAgentSpeech({ body: {} }, emptyResponse);
  assert.equal(emptyResponse.statusCode, 400);

  const invalidMimeResponse = createResponse();
  await transcribeAgentSpeech({
    body: { audio: 'AQIDBA==', mimeType: 'application/octet-stream' },
  }, invalidMimeResponse);
  assert.equal(invalidMimeResponse.statusCode, 400);

  const invalidDataResponse = createResponse();
  await transcribeAgentSpeech({
    body: { audio: 'not-base64!', mimeType: 'audio/webm' },
  }, invalidDataResponse);
  assert.equal(invalidDataResponse.statusCode, 400);
});

test('seller product drafts only accept known categories and valid numeric facts', () => {
  const action = safeAction({
    intent: 'seller_product_draft',
    productDraft: {
      name: 'Cotton shirt',
      description: 'A shirt described by the seller.',
      department: 'Menswear',
      category: 'Shirts',
      price: 'not provided',
      stock: '-2',
      imageUrl: 'https://invented.example/image.jpg',
    },
  }, [], null, 'seller', departments);

  assert.equal(action.type, 'seller_product_draft');
  assert.equal(action.productDraft.department, 'menswear');
  assert.equal(action.productDraft.category, 'Shirts');
  assert.equal(action.productDraft.price, '');
  assert.equal(action.productDraft.stock, '');
  assert.equal(action.productDraft.imageUrl, '');
});

test('administrator approval actions can only target an exact pending product name', () => {
  const pendingRequests = [{ _id: 'request-1', name: 'Cotton shirt' }];
  const action = safeAction({
    intent: 'admin_approve_product',
    productName: 'Cotton shirt',
  }, [], null, 'administrator', [], pendingRequests);

  assert.equal(action.type, 'approve_seller_product');
  assert.equal(action.product._id, 'request-1');
  assert.equal(safeAction({
    intent: 'admin_approve_product',
    productName: 'Other shirt',
  }, [], null, 'administrator', [], pendingRequests).type, 'none');
});

test('seller and customer roles cannot receive administrator approval actions', () => {
  const data = { intent: 'admin_approve_product', productName: 'Cotton shirt' };
  const pendingRequests = [{ _id: 'request-1', name: 'Cotton shirt' }];

  assert.equal(safeAction(data, [], null, 'seller', departments, pendingRequests).type, 'none');
  assert.equal(safeAction(data, [], null, 'customer', departments, pendingRequests).type, 'none');
});

test('customer shopping actions only target products from verified context', () => {
  const recentProducts = [
    { _id: 'product-1', slug: 'shirt-one', name: 'First shirt', stock: 5, sizes: ['S', 'M'], colors: [{ name: 'Navy', hex: '#000080', isAvailable: true }] },
    { _id: 'product-2', slug: 'shirt-two', name: 'Second shirt', stock: 3, sizes: ['M'], colors: [{ name: 'Black', hex: '#000000', isAvailable: true }] },
  ];
  const openAction = safeAction({
    intent: 'open_product',
    productIndex: 2,
    size: 'M',
    color: 'Black',
    quantity: 2,
  }, [], null, 'customer', [], [], [], null, recentProducts);

  assert.deepEqual(openAction, {
    type: 'open_product',
    productSlug: 'shirt-two',
    size: 'M',
    color: 'Black',
    quantity: 2,
  });

  const addAction = safeAction({
    intent: 'add_to_cart',
    productIndex: 2,
    quantity: 2,
    size: 'M',
    color: 'Black',
  }, [], null, 'customer', [], [], [], null, recentProducts);
  assert.equal(addAction.type, 'add_to_cart');
  assert.equal(addAction.productSlug, 'shirt-two');
  assert.equal(addAction.quantity, 2);
  assert.deepEqual(addAction.color, { name: 'Black', hex: '#000000' });
  assert.equal(safeAction({
    intent: 'open_product',
    productSlug: 'unverified-product',
  }, [], null, 'customer').type, 'none');
});

test('customer cart actions require a unique current cart line and never expose payment actions', () => {
  const cartContext = [
    { slug: 'shirt-one', name: 'First shirt', quantity: 1, size: 'S', color: 'Navy' },
    { slug: 'shirt-one', name: 'First shirt', quantity: 1, size: 'M', color: 'Black' },
  ];
  assert.equal(safeAction({
    intent: 'cart_management',
    cartOperation: 'remove',
    productSlug: 'shirt-one',
  }, [], null, 'customer', [], [], [], null, [], cartContext).type, 'none');

  assert.deepEqual(safeAction({
    intent: 'cart_management',
    cartOperation: 'remove',
    productSlug: 'shirt-one',
    size: 'M',
    color: 'Black',
  }, [], null, 'customer', [], [], [], null, [], cartContext), {
    type: 'cart_operation',
    operation: 'remove',
    productSlug: 'shirt-one',
    size: 'M',
    color: 'Black',
  });

  assert.deepEqual(safeAction({
    intent: 'fill_checkout_fields',
    checkoutFields: {
      fullName: '  Customer Name  ',
      phone: '+92 300 1234567',
      paymentReference: 'must not pass through',
    },
  }, [], null, 'customer'), {
    type: 'fill_checkout_fields',
    fields: { fullName: 'Customer Name', phone: '+92 300 1234567' },
  });
});

test('administrator payment actions are scoped to one exact pending order', () => {
  const pendingOrders = [{
    _id: 'order-1',
    orderNumber: 'MATX-1001',
    total: 2500,
    currency: 'PKR',
    paymentStatus: 'pending',
    paymentMethod: 'bank_transfer',
    paymentReference: 'TX-123',
    customerName: 'Customer',
    items: ['Shirt'],
  }];
  const action = safeAction({
    intent: 'admin_confirm_payment',
    orderNumber: 'MATX-1001',
  }, [], null, 'administrator', [], [], pendingOrders);

  assert.equal(action.type, 'confirm_payment');
  assert.equal(action.order._id, 'order-1');
  assert.equal(action.order.paymentReference, 'TX-123');
  assert.equal(safeAction({
    intent: 'admin_confirm_payment',
    orderNumber: 'MATX-1002',
  }, [], null, 'administrator', [], [], pendingOrders).type, 'none');
  assert.equal(safeAction({
    intent: 'admin_confirm_payment',
    orderNumber: 'MATX-1001',
  }, [], null, 'seller', [], [], pendingOrders).type, 'none');
});

test('ambiguous order numbers do not yield a payment confirmation action', () => {
  const pendingOrders = [
    { orderNumber: 'MATX-1001' },
    { orderNumber: 'MATX-1001' },
  ];

  assert.equal(safeAction({
    intent: 'admin_confirm_payment',
    orderNumber: 'MATX-1001',
  }, [], null, 'administrator', [], [], pendingOrders).type, 'none');
});

test('administrator seller rejection actions require exact pending seller identity', () => {
  const adminContext = {
    pendingSellers: [
      { _id: 'seller-1', name: 'Ahsan Store' },
    ],
  };
  const approved = safeAction({
    intent: 'admin_reject_seller',
    sellerName: 'Ahsan Store',
  }, [], null, 'administrator', [], [], [], adminContext);
  assert.equal(approved.type, 'reject_seller_account');
  assert.equal(approved.seller._id, 'seller-1');

  assert.equal(safeAction({
    intent: 'admin_reject_seller',
    sellerName: 'Unknown Store',
  }, [], null, 'administrator', [], [], [], adminContext).type, 'none');
});

test('administrator high-impact order and undo intents return exact action proposals', () => {
  const pendingOrders = [{ _id: 'order-1', orderNumber: 'MATX-2001' }];
  const cancelAction = safeAction({
    intent: 'admin_order_status',
    orderNumber: 'MATX-2001',
    orderStatus: 'cancelled',
  }, [], null, 'administrator', [], [], pendingOrders);
  assert.equal(cancelAction.type, 'update_order_status');
  assert.equal(cancelAction.status, 'cancelled');
  assert.equal(safeAction({
    intent: 'admin_order_status',
    orderNumber: 'MATX-2001',
    orderStatus: 'bogus',
  }, [], null, 'administrator', [], [], pendingOrders).type, 'none');
  assert.equal(safeAction({
    intent: 'admin_undo',
  }, [], null, 'administrator', [], [], pendingOrders).type, 'undo_last_action');
});

test('order model stores a payment slip and Gemini review status', () => {
  const order = new Order({
    orderNumber: 'DS-SLIP-1',
    user: '507f1f77bcf86cd799439011',
    items: [{
      product: '507f1f77bcf86cd799439012',
      name: 'Test shirt',
      imageUrl: '/uploads/test.png',
      price: 2500,
      quantity: 1,
    }],
    shippingAddress: {
      fullName: 'Test Customer',
      phone: '+923001234567',
      address: 'Test address',
      city: 'Lahore',
      postalCode: '54000',
    },
    subtotal: 2500,
    shippingFee: 250,
    total: 2750,
    paymentReference: 'TX-123',
    paymentSlipUrl: 'data:image/png;base64,iVBORw0KGgo=',
    paymentSlipReview: {
      status: 'review_needed',
      amountText: 'PKR 2,750',
      matchAmount: true,
      summary: 'Review amount and reference.',
    },
  });

  assert.equal(order.paymentSlipUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(order.paymentSlipReview.status, 'review_needed');
  assert.equal(order.paymentSlipReview.matchAmount, true);
});
