import assert from 'node:assert/strict';
import test from 'node:test';
import Product from '../models/Product.js';
import { getSitemap } from '../controllers/seoController.js';

test('sitemap lists public pages, department routes, and active product slugs', async () => {
  const expectedProducts = [
    { slug: 'everyday-shirt', updatedAt: new Date('2026-12-01T12:00:00.000Z') },
  ];
  let selectedFields = '';
  const query = {
    select(fields) {
      selectedFields = fields;
      return this;
    },
    async lean() {
      return expectedProducts;
    },
  };
  const originalFind = Product.find;
  Product.find = (filter) => {
    assert.deepEqual(filter, {
      isActive: true,
      approvalStatus: { $nin: ['pending', 'rejected'] },
    });
    return query;
  };

  const response = {
    statusCode: 0,
    contentType: '',
    body: '',
    status(code) {
      this.statusCode = code;
      return this;
    },
    type(value) {
      this.contentType = value;
      return this;
    },
    set() {
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await getSitemap({}, response, (error) => {
      throw error;
    });
  } finally {
    Product.find = originalFind;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(response.contentType, 'application/xml');
  assert.equal(selectedFields, 'slug updatedAt');
  assert.match(response.body, /https:\/\/dhaaga-studio-x\.vercel\.app\/contact/);
  assert.match(response.body, /https:\/\/dhaaga-studio-x\.vercel\.app\/guides/);
  assert.match(response.body, /\/guides\/small-home-storage-ideas/);
  assert.match(response.body, /\/departments\/womenswear\/kurtas-tunics/);
  assert.match(response.body, /\/products\/everyday-shirt/);
  assert.match(response.body, /<lastmod>2026-12-01T12:00:00\.000Z<\/lastmod>/);
});
