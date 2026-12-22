import assert from 'node:assert/strict'
import test from 'node:test'
import catalogProducts from '../data/catalogProducts.js'
import demoCatalogProducts from '../data/demoCatalogProducts.js'
import departmentStarterProducts from '../data/departmentStarterProducts.js'
import productDepartments from '../data/productDepartments.js'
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

test('demo catalog brings seeded inventory to at least 1,000 active products', () => {
  const allSeededProducts = [...products, ...departmentStarterProducts, ...demoCatalogProducts]
  const demoSlugs = demoCatalogProducts.map((product) => product.slug)

  assert.equal(demoCatalogProducts.length, 370)
  assert.equal(allSeededProducts.length, 1000)
  assert.equal(new Set(allSeededProducts.map((product) => product.slug)).size, 1000)
  assert.ok(demoCatalogProducts.every((product) => product.isActive && product.isDemoProduct))
  assert.equal(new Set(demoSlugs).size, demoSlugs.length)

  for (const [index, department] of productDepartments.slice(0, 11).entries()) {
    const departmentProducts = demoCatalogProducts.filter((product) => product.department === department.slug)
    assert.equal(departmentProducts.length, index < 7 ? 34 : 33)
    assert.ok(departmentProducts.every((product) => (
      department.subcategories.some(({ name }) => name === product.category)
    )))
  }
})
