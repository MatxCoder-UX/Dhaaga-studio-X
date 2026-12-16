import assert from 'node:assert/strict';
import test from 'node:test';
import { safeAction } from '../controllers/aiController.js';

const departments = [{
  slug: 'menswear',
  name: 'Menswear',
  subcategories: [{ slug: 'shirts', name: 'Shirts' }],
}];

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
