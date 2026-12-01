import assert from 'node:assert/strict'
import test from 'node:test'
import catalogProducts from '../data/catalogProducts.js'
import seedProducts from '../data/seedProducts.js'

const products = [...seedProducts, ...catalogProducts]
const expectedCategories = ['T-Shirts', 'Shirts', 'Hoodies', 'Shoes', 'Caps', 'Sunglasses']

test('starter catalog contains exactly 100 unique products in each category', () => {
  for (const category of expectedCategories) {
    const categoryProducts = products.filter((product) => product.category === category)
    assert.equal(categoryProducts.length, 100, `${category} should contain 100 products`)
    assert.equal(new Set(categoryProducts.map((product) => product.slug)).size, 100, `${category} slugs should be unique`)
    assert.equal(new Set(categoryProducts.map((product) => product.name)).size, 100, `${category} names should be unique`)
    assert.ok(categoryProducts.every((product) => product.price > 0), `${category} prices should be positive PKR amounts`)
    assert.ok(categoryProducts.every((product) => product.department === 'menswear'), `${category} products should belong to Men's Wear`)
  }
})
