import assert from 'node:assert/strict';
import test from 'node:test';
import Product from '../models/Product.js';
import { getProducts } from '../controllers/productController.js';

test('public product lists select only fields required by collection cards', async () => {
  const expectedProducts = [{ _id: 'product-id', name: 'Everyday shirt', sizes: [], colors: [] }];
  let selectedFields = '';
  const query = {
    sort() {
      return this;
    },
    select(fields) {
      selectedFields = fields;
      return this;
    },
    async lean() {
      return expectedProducts;
    },
  };
  const originalFind = Product.find;
  let findFilter;
  Product.find = (filter) => {
    findFilter = filter;
    return query;
  };

  const response = {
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
  };

  try {
    await getProducts({ query: {} }, response, (error) => {
      throw error;
    });
  } finally {
    Product.find = originalFind;
  }

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, expectedProducts);
  assert.deepEqual(findFilter, {
    isActive: true,
    approvalStatus: 'approved',
  });
  assert.match(selectedFields, /\bname\b/);
  assert.match(selectedFields, /\bimageUrl\b/);
  assert.match(selectedFields, /\bprice\b/);
  assert.match(selectedFields, /\bcolors\.name\b/);
  assert.match(selectedFields, /\bsizes\b/);
  assert.match(selectedFields, /\btags\b/);
  assert.doesNotMatch(selectedFields, /\bfeatures\b|\buses\b|\bmaterial\b|\bdimensions\b|\bcareInstructions\b/);
});
