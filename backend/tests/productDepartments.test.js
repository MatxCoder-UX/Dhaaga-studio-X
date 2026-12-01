import assert from 'node:assert/strict'
import test from 'node:test'
import productDepartments from '../data/productDepartments.js'
import departmentStarterProducts from '../data/departmentStarterProducts.js'

test('the store has ten departments with six unique subcategories each', () => {
  assert.equal(productDepartments.length, 10)
  assert.equal(new Set(productDepartments.map(({ slug }) => slug)).size, 10)
  assert.deepEqual(productDepartments.map(({ slug }) => slug), [
    'menswear',
    'womenswear',
    'kids',
    'home-decor',
    'home-appliances',
    'accessories',
    'footwear',
    'beauty-personal-care',
    'electronics-gadgets',
    'sports-fitness',
  ])

  for (const department of productDepartments) {
    assert.equal(department.subcategories.length, 6, `${department.name} should have six subcategories`)
    assert.equal(
      new Set(department.subcategories.map(({ slug }) => slug)).size,
      6,
      `${department.name} subcategory slugs should be unique`,
    )
    assert.ok(department.subcategories.every(({ name, slug }) => name && slug))
  }
})

test('the existing menswear subcategories are preserved', () => {
  const menswear = productDepartments.find(({ slug }) => slug === 'menswear')
  assert.deepEqual(menswear.subcategories.map(({ name }) => name), [
    'T-Shirts',
    'Shirts',
    'Hoodies',
    'Shoes',
    'Caps',
    'Sunglasses',
  ])
})

test('starter catalog has a distinct product in every seeded legacy department subcategory', () => {
  const seededDepartments = productDepartments.filter(({ slug }) => (
    ['womenswear', 'kids', 'home-decor', 'home-appliances', 'accessories'].includes(slug)
  ))
  const slugs = departmentStarterProducts.map(({ slug }) => slug)

  assert.equal(departmentStarterProducts.length, 30)
  assert.equal(new Set(slugs).size, slugs.length)
  for (const department of seededDepartments) {
    for (const subcategory of department.subcategories) {
      assert.ok(
        departmentStarterProducts.some((product) => (
          product.department === department.slug && product.category === subcategory.name
        )),
        `${department.name} / ${subcategory.name} should have a starter product`,
      )
    }
  }
})
