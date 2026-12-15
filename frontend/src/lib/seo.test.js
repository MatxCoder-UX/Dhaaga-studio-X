import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createArticleStructuredData,
  createProductStructuredData,
  getCanonicalUrl,
  truncateDescription,
} from './seo.js'

test('article structured data includes its canonical URL and publication date', () => {
  const structuredData = createArticleStructuredData({
    title: 'Small Home Storage Ideas',
    summary: 'Practical ideas to organize a small home.',
    publishedAt: '2026-12-15',
  }, '/guides/small-home-storage-ideas')

  assert.equal(structuredData['@type'], 'Article')
  assert.equal(structuredData.mainEntityOfPage, 'https://dhaaga-studio-x.vercel.app/guides/small-home-storage-ideas')
  assert.equal(structuredData.datePublished, '2026-12-15')
})

test('canonical URLs use the production origin and omit query strings and trailing slashes', () => {
  assert.equal(
    getCanonicalUrl('/products/everyday-shirt/?ref=home'),
    'https://dhaaga-studio-x.vercel.app/products/everyday-shirt',
  )
})

test('meta descriptions are normalized and capped without cutting a word', () => {
  const description = truncateDescription('Everyday fashion for Pakistan. '.repeat(8))

  assert.ok(description.length <= 160)
  assert.ok(description.endsWith('...'))
  assert.ok(!description.slice(0, -3).endsWith(' '))
})

test('product structured data describes the current PKR offer and stock state', () => {
  const structuredData = createProductStructuredData({
    name: 'Everyday Shirt',
    brand: 'Dhaaga',
    category: 'Shirts',
    stock: 3,
  }, {
    price: 2500,
    imageUrl: 'https://images.example/shirt.jpg',
    pathname: '/products/everyday-shirt',
  })

  assert.equal(structuredData['@type'], 'Product')
  assert.equal(structuredData.offers.priceCurrency, 'PKR')
  assert.equal(structuredData.offers.price, '2500')
  assert.equal(structuredData.offers.availability, 'https://schema.org/InStock')
  assert.equal(structuredData.offers.url, 'https://dhaaga-studio-x.vercel.app/products/everyday-shirt')
})
