import assert from 'node:assert/strict';
import test from 'node:test';
import ProductCategoryRequest from '../models/ProductCategoryRequest.js';
import User from '../models/User.js';
import productDepartments from '../data/productDepartments.js';
import { readProduct } from '../controllers/productController.js';
import { getApprovedProductDepartments } from '../services/productCategories.js';

const productInput = {
  name: 'Handwoven Market Basket',
  description: 'A practical handwoven basket.',
  department: 'artisan-goods',
  category: 'Handwoven',
  imageUrl: 'https://example.test/market-basket.webp',
  price: 2500,
  stock: 5,
};

test('new accounts receive server-derived numeric account codes', async () => {
  const accounts = [
    { role: 'admin', accountType: 'customer', expected: 1 },
    { role: 'user', accountType: 'customer', expected: 2 },
    { role: 'user', accountType: 'seller', expected: 3 },
  ];

  for (const [index, account] of accounts.entries()) {
    const user = new User({
      name: `Account ${index}`,
      email: `account-${index}@example.test`,
      password: 'stored-hash',
      role: account.role,
      accountType: account.accountType,
    });
    await user.validate();
    assert.equal(user.accountCode, account.expected);
  }
});

test('seller product validation accepts an administrator-approved custom category', () => {
  const departments = [{
    slug: 'artisan-goods',
    name: 'Artisan Goods',
    subcategories: [{ slug: 'handwoven', name: 'Handwoven' }],
  }];
  const result = readProduct(productInput, null, departments);

  assert.equal(result.error, undefined);
  assert.equal(result.value.department, 'artisan-goods');
  assert.equal(result.value.category, 'Handwoven');
});

test('category feed groups only approved seller proposals with the existing catalog', async () => {
  const originalFind = ProductCategoryRequest.find;
  const requests = [
    {
      departmentName: 'Artisan Goods',
      departmentSlug: 'artisan-goods',
      subcategoryName: 'Handwoven',
      subcategorySlug: 'handwoven',
    },
    {
      departmentName: 'Artisan Goods',
      departmentSlug: 'artisan-goods',
      subcategoryName: 'Ceramics',
      subcategorySlug: 'ceramics',
    },
  ];
  let filter;
  ProductCategoryRequest.find = (query) => {
    filter = query;
    return {
      select() {
        return {
          sort() {
            return { lean: async () => requests };
          },
        };
      },
    };
  };

  try {
    const departments = await getApprovedProductDepartments();
    const artisanDepartment = departments.find(({ slug }) => slug === 'artisan-goods');

    assert.deepEqual(filter, { status: 'approved' });
    assert.equal(artisanDepartment.name, 'Artisan Goods');
    assert.deepEqual(
      artisanDepartment.subcategories.map(({ slug }) => slug),
      ['handwoven', 'ceramics'],
    );
    assert.equal(departments.length, productDepartments.length + 1);
  } finally {
    ProductCategoryRequest.find = originalFind;
  }
});
