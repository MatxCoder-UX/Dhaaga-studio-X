import assert from 'node:assert/strict';
import test from 'node:test';
import productDepartments from '../data/productDepartments.js';
import { readProduct } from '../controllers/productController.js';

const validListing = {
  name: 'Lightweight everyday shirt',
  description: 'A breathable shirt designed for everyday use.',
  department: 'menswear',
  category: 'T-Shirts',
  imageUrl: 'https://images.example.com/shirt.jpg',
  price: 2500,
  stock: 10,
  tags: 'cotton shirt\ncasual wear',
  seoTitle: 'Everyday cotton shirt',
  seoDescription: 'Shop a lightweight everyday cotton shirt.',
};

test('product creation accepts SEO metadata and searchable tags', () => {
  const result = readProduct(validListing, null, productDepartments);

  assert.equal(result.error, undefined);
  assert.equal(result.value.seoTitle, validListing.seoTitle);
  assert.equal(result.value.seoDescription, validListing.seoDescription);
  assert.deepEqual(result.value.tags, ['cotton shirt', 'casual wear']);
});

test('product updates preserve optional SEO metadata and tags when omitted', () => {
  const result = readProduct({
    ...validListing,
    tags: undefined,
    seoTitle: undefined,
    seoDescription: undefined,
  }, {
    department: 'menswear',
    tags: ['existing tag'],
    seoTitle: 'Existing SEO title',
    seoDescription: 'Existing SEO description',
  }, productDepartments);

  assert.equal(result.error, undefined);
  assert.deepEqual(result.value.tags, ['existing tag']);
  assert.equal(result.value.seoTitle, 'Existing SEO title');
  assert.equal(result.value.seoDescription, 'Existing SEO description');
});

test('product metadata rejects oversized tags and SEO descriptions', () => {
  const oversizedTag = readProduct({ ...validListing, tags: ['x'.repeat(33)] }, null, productDepartments);
  const oversizedSeo = readProduct({ ...validListing, seoDescription: 'x'.repeat(321) }, null, productDepartments);

  assert.match(oversizedTag.error, /32 characters/);
  assert.match(oversizedSeo.error, /SEO title/);
});
