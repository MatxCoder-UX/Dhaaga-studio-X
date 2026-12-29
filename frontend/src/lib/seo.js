export const SITE_URL = 'https://dhaaga-studio-x.vercel.app'
export const DEFAULT_OG_IMAGE = 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&h=630&q=80'

export const truncateDescription = (value, maxLength = 160) => {
  const description = String(value || '').replace(/\s+/g, ' ').trim()
  if (description.length <= maxLength) return description

  const shortened = description.slice(0, Math.max(0, maxLength - 3))
  const wordBoundary = shortened.lastIndexOf(' ')
  const cleanDescription = wordBoundary > shortened.length * 0.65
    ? shortened.slice(0, wordBoundary)
    : shortened

  return `${cleanDescription.trimEnd()}...`
}

export const getCanonicalUrl = (pathname = '/') => {
  const path = String(pathname || '/').split(/[?#]/, 1)[0] || '/'
  const normalizedPath = path === '/'
    ? '/'
    : `/${path.replace(/^\/+|\/+$/g, '')}`

  return `${SITE_URL}${normalizedPath}`
}

export const createStoreStructuredData = () => ([
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Dhaaga Studio',
    url: SITE_URL,
    description: 'Online fashion, clothing, shoes, accessories and home essentials store in Pakistan.',
    areaServed: {
      '@type': 'Country',
      name: 'Pakistan',
    },
    priceRange: 'PKR',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Dhaaga Studio',
    url: SITE_URL,
    description: 'Everyday fashion, accessories and home essentials in Pakistan.',
    inLanguage: 'en-PK',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/?search={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  },
])

export const createArticleStructuredData = (article, pathname) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: article.title,
  description: truncateDescription(article.summary),
  datePublished: article.publishedAt,
  dateModified: article.publishedAt,
  author: {
    '@type': 'Organization',
    name: 'Dhaaga Studio',
  },
  publisher: {
    '@type': 'Organization',
    name: 'Dhaaga Studio',
    url: SITE_URL,
  },
  mainEntityOfPage: getCanonicalUrl(pathname),
  image: [DEFAULT_OG_IMAGE],
})

export const createProductStructuredData = (product, { price, imageUrl, pathname }) => {
  if (!product?.name || !Number.isFinite(Number(price))) return null

  const productUrl = getCanonicalUrl(pathname)
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: String(product.description || '').trim(),
    brand: {
      '@type': 'Brand',
      name: product.brand || 'Dhaaga Studio',
    },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'PKR',
      price: Number(price).toFixed(0),
      availability: Number(product.stock) > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  }

  if (product.category) schema.category = product.category
  if (imageUrl) schema.image = [imageUrl]

  return schema
}
