import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isExplicitNavigationCommand,
  getNextOrderStatus,
  resolveAdminOrderCommand,
  resolveAdminProductEditRequest,
  resolveExplicitNavigationCommand,
} from './alphaMatxCapabilities.js'

const departments = [
  {
    name: "Men's Wear",
    slug: 'menswear',
    subcategories: [
      { name: 'Shirts', slug: 'shirts' },
      { name: 'Shoes', slug: 'shoes' },
    ],
  },
  {
    name: 'Footwear',
    slug: 'footwear',
    subcategories: [{ name: 'Shoes', slug: 'shoes' }],
  },
  {
    name: "Women's Wear",
    slug: 'womenswear',
    subcategories: [{ name: "Women's Clothing", slug: 'womens-clothing' }],
  },
]

test('explicit natural navigation resolves known store destinations without an AI round trip', () => {
  assert.equal(isExplicitNavigationCommand("Men's collection kholo."), true)
  assert.deepEqual(resolveExplicitNavigationCommand("Men's collection kholo.", departments), {
    toolName: 'open_category',
    args: { category: "Men's Wear" },
  })
  assert.deepEqual(resolveExplicitNavigationCommand('top selling products dikhao', departments), {
    toolName: 'navigate_to',
    args: { destination: 'top-selling' },
  })
})

test('explicit category navigation asks for clarification when the catalog name is ambiguous', () => {
  assert.deepEqual(resolveExplicitNavigationCommand('Shoes category kholo', departments), {
    ambiguous: [
      { category: 'Shoes', department: "Men's Wear", path: '/departments/menswear/shoes' },
      { category: 'Shoes', department: 'Footwear', path: '/departments/footwear/shoes' },
    ],
  })
})

test('a department-qualified subcategory resolves to the deeper category route', () => {
  assert.deepEqual(resolveExplicitNavigationCommand("Men's Wear shoes category kholo", departments), {
    toolName: 'open_category',
    args: { category: 'Shoes', department: "Men's Wear" },
  })
})

test('Urdu back commands are resolved before catalog-name normalization', () => {
  assert.deepEqual(resolveExplicitNavigationCommand('واپس جاؤ'), {
    toolName: 'go_back',
    args: {},
  })
})

test('ordinary mentions without a navigation command are left to normal intent handling', () => {
  assert.equal(resolveExplicitNavigationCommand("I like men's collection.", departments), null)
})

test('admin product edits match the product named in the command and parse Roman Urdu stock quantities', () => {
  const products = [
    { _id: 'shirt', name: 'Linen-Blend Summer Shirt - Beige' },
    { _id: 'dress', name: 'Linen Summer Dress - Beige' },
  ]

  assert.deepEqual(resolveAdminProductEditRequest(
    'Linen-Blend Summer Shirt - Beige ko edit karo quantity 5 karo',
    products,
  ), {
    product: products[0],
    ambiguous: false,
    stock: 5,
    needsProductName: false,
  })
})

test('admin stock commands with a named product resolve without an edit verb', () => {
  const products = [{ _id: 'shirt', name: 'Linen Summer Shirt' }]

  assert.deepEqual(resolveAdminProductEditRequest(
    'Linen Summer Shirt ki quantity 5 karo',
    products,
  ), {
    product: products[0],
    ambiguous: false,
    stock: 5,
    needsProductName: false,
  })
})

test('admin product edit does not guess when the user only says this product', () => {
  const products = [{ _id: 'shirt', name: 'Linen-Blend Summer Shirt - Beige' }]

  assert.deepEqual(resolveAdminProductEditRequest('is product ko edit karo', products), {
    product: null,
    ambiguous: false,
    stock: null,
    needsProductName: true,
  })
})

test('admin product edits can resolve a complete product name without the word product', () => {
  const products = [{ _id: 'shirt', name: 'Linen-Blend Summer Shirt - Beige' }]

  assert.equal(
    resolveAdminProductEditRequest('edit Linen-Blend Summer Shirt - Beige', products)?.product?._id,
    'shirt',
  )
})

test('unrelated admin edits are left to normal intent handling', () => {
  assert.equal(resolveAdminProductEditRequest('update my profile', []), null)
})

test('admin product edit asks for clarification when product names are duplicated', () => {
  const products = [
    { _id: 'first', name: 'Classic Shirt' },
    { _id: 'second', name: 'Classic Shirt' },
  ]

  assert.deepEqual(resolveAdminProductEditRequest('edit Classic Shirt', products), {
    product: null,
    ambiguous: true,
    stock: null,
    needsProductName: true,
  })
})

test('admin order commands extract an exact order number and recognize the requested next step', () => {
  assert.deepEqual(
    resolveAdminOrderCommand('DS-MY8H0VFO-E6D6 is order ki payment confirm ker di hy check kero baqi step karo'),
    {
      orderNumber: 'DS-MY8H0VFO-E6D6',
      paymentCheck: true,
      nextStep: true,
      requestedStatus: 'processing',
    },
  )
})

test('admin order commands recognize Roman Urdu shipping and delivery requests', () => {
  assert.deepEqual(resolveAdminOrderCommand('Order DS-MY8HPZR7-5006 ko shipped karo'), {
    orderNumber: 'DS-MY8HPZR7-5006',
    paymentCheck: false,
    nextStep: false,
    requestedStatus: 'shipped',
  })
  assert.equal(resolveAdminOrderCommand('DS-MY8HPZR7-5006 deliver kar do')?.requestedStatus, 'delivered')
})

test('admin order status helper only offers the next valid fulfillment transition', () => {
  assert.equal(getNextOrderStatus('pending'), 'processing')
  assert.equal(getNextOrderStatus('confirmed'), 'processing')
  assert.equal(getNextOrderStatus('processing'), 'shipped')
  assert.equal(getNextOrderStatus('shipped'), 'delivered')
  assert.equal(getNextOrderStatus('delivered'), null)
})

test('admin order command resolver ignores a bare order number or unrelated text', () => {
  assert.equal(resolveAdminOrderCommand('DS-MY8H0VFO-E6D6'), null)
  assert.equal(resolveAdminOrderCommand('edit Linen Summer Shirt'), null)
})
