export const SITE_ROUTE_REGISTRY = [
  { name: 'Home and shop', path: '/' },
  { name: 'Product detail', path: '/products/:slug' },
  { name: 'Department', path: '/departments/:departmentSlug' },
  { name: 'Category', path: '/departments/:departmentSlug/:subcategorySlug' },
  { name: 'Collection', path: '/collections/:slug' },
  { name: 'Top selling', path: '/top-selling' },
  { name: 'Trending', path: '/trending' },
  { name: 'New arrivals', path: '/new-arrivals' },
  { name: 'Featured', path: '/featured' },
  { name: 'Hot sale', path: '/hot-sale' },
  { name: 'Most recommended', path: '/most-recommended' },
  { name: 'Cart', path: '/cart' },
  { name: 'Checkout', path: '/checkout' },
  { name: 'Favorites', path: '/favorites' },
  { name: 'Orders', path: '/orders' },
  { name: 'Contact and support', path: '/contact' },
  { name: 'Guides', path: '/guides' },
  { name: 'Terms', path: '/terms' },
]

export const SITE_CAPABILITY_REGISTRY = {
  routes: SITE_ROUTE_REGISTRY,
  productFilters: ['search', 'department', 'category', 'minimum price', 'maximum price', 'size', 'color', 'in-stock', 'featured'],
  productSortOptions: ['featured', 'newest', 'price-low', 'price-high'],
  listingBehavior: { pageSize: 12, pagination: true, infiniteScroll: false },
  cart: ['view', 'add', 'remove', 'change quantity'],
  checkout: { fields: ['fullName', 'phone', 'address', 'city', 'postalCode'], orderSubmissionRequiresCustomer: true },
  support: {
    complaints: { endpoint: 'POST /api/complaints', confirmationRequired: true, editableDraft: true },
    reviews: { endpoint: 'POST /api/reviews', confirmationRequired: true, requiresSignIn: true, requiresDeliveredOrder: true },
  },
  scrollTargets: ['page', 'product-listing', 'shop', 'department-products', 'reviews', 'contact', 'cart-items', 'checkout-shipping'],
  unsupportedControls: ['infinite scrolling', 'nested subcategory levels', 'arbitrary external links'],
}

const normalizeCatalogName = (value) => String(value || '')
  .normalize('NFKC')
  .replace(/[’']/g, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()

export const resolveAdminProductEditRequest = (value, products = []) => {
  const text = normalizeCatalogName(value)
  const editIntent = /\b(?:edit|update|open|manage|change|restock)\b|(?:تبدیل|اپڈیٹ|ایڈٹ)/i.test(value)
  const stockIntent = /\b(?:stock|inventory|quantity|qty|restock)\b|(?:اسٹاک|مقدار)/i.test(value)
  if (!editIntent && !stockIntent) return null

  const matches = products
    .filter((product) => {
      const name = normalizeCatalogName(product.name)
      return name && ` ${text} `.includes(` ${name} `)
    })
    .sort((first, second) => normalizeCatalogName(second.name).length - normalizeCatalogName(first.name).length)
  const longestNameLength = matches.length ? normalizeCatalogName(matches[0].name).length : 0
  const bestMatches = matches.filter((product) => normalizeCatalogName(product.name).length === longestNameLength)
  const product = bestMatches.length === 1 ? bestMatches[0] : null
  const mentionsProduct = /\b(?:product|item|this|that|is|ye|isko|usko)\b|(?:پروڈکٹ|مصنوعات|اس پروڈکٹ)/i.test(value)
  if (!product && !bestMatches.length && !stockIntent && !mentionsProduct) return null
  const quantityMatch = value.match(/\b(?:quantity|qty)\s*(?:(?:of|to|at|is|ko|kar|karo|set|do)\s*)*(\d{1,6})\b/i)
    || value.match(/\b(?:stock|inventory)\b.*?\b(?:to|at|is|ko)\s*(\d{1,6})\b/i)
  const stock = stockIntent && quantityMatch ? Number(quantityMatch[1]) : null

  return {
    product,
    ambiguous: bestMatches.length > 1,
    stock,
    needsProductName: !product,
  }
}

export const resolveAdminOrderCommand = (value) => {
  const orderNumber = value.match(/\b[A-Z]{2,8}-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/i)?.[0]
  if (!orderNumber) return null
  if (!/\b(?:order|payment|paid|confirm|check|review|verify|status|process|step|ship(?:ped|ping)?|dispatch(?:ed)?|deliver(?:ed|y)?|bhej|pohanch|baqi|agla|aagay)\b|(?:آرڈر|پیمنٹ|ادائیگی|تصدیق|چیک|اسٹیٹس|اگلا|باقی)/i.test(value)) {
    return null
  }
  const requestedStatus = /\b(?:deliver(?:ed|y)?)\b|\bpohanch(?:ao|a|gaya|gayi)?\b/i.test(value)
    ? 'delivered'
    : /\b(?:ship(?:ped|ping)?|dispatch(?:ed)?)\b|\bbhej(?:o|na)?\b/i.test(value)
      ? 'shipped'
      : /\b(?:process(?:ing)?)\b/i.test(value)
        ? 'processing'
        : null
  const nextStep = /\b(?:process|processing|step|baqi|agla|aagay)\b|(?:اگلا|باقی|آگے)/i.test(value)
  return {
    orderNumber,
    paymentCheck: /\b(?:payment|paid|confirm|check|review|verify)\b|(?:پیمنٹ|ادائیگی|تصدیق|چیک)/i.test(value),
    nextStep,
    requestedStatus: requestedStatus || (nextStep ? 'processing' : null),
  }
}

export const getNextOrderStatus = (status) => ({
  pending: 'processing',
  confirmed: 'processing',
  processing: 'shipped',
  shipped: 'delivered',
}[status] || null)

const departmentAliases = new Map([
  ['mens collection', 'menswear'],
  ['men collection', 'menswear'],
  ['womens collection', 'womenswear'],
  ['women collection', 'womenswear'],
])

const explicitNavigationVerbs = /\b(?:open|show|go to|navigate to|visit|browse|back|previous)\b|(?:kholo|khol do|dikhao|dikhayen|dikhayein|wapas|پیچھے|واپس|کھولو|کھولیں|دکھاؤ|دکھائیں)/i;

const containsCatalogPhrase = (text, phrase) => {
  const normalizedPhrase = normalizeCatalogName(phrase);
  return normalizedPhrase && ` ${text} `.includes(` ${normalizedPhrase} `);
};

export const isExplicitNavigationCommand = (value) => (
  typeof value === 'string' && explicitNavigationVerbs.test(value)
);

export const resolveExplicitNavigationCommand = (value, departments = []) => {
  if (!isExplicitNavigationCommand(value)) return null;
  if (/(?:واپس|پیچھے|پچھلے صفحے|پچھلی کیٹیگری)/i.test(value)) {
    return { toolName: 'go_back', args: {} };
  }
  const text = normalizeCatalogName(value);
  if (/\b(?:go back|back|previous page|previous category|wapas)\b/i.test(text)) {
    return { toolName: 'go_back', args: {} };
  }

  const destinations = [
    { destination: 'top-selling', phrases: ['top selling', 'best selling', 'top sellers'] },
    { destination: 'new-arrivals', phrases: ['new arrivals', 'latest arrivals'] },
    { destination: 'most-recommended', phrases: ['most recommended', 'recommended products'] },
    { destination: 'trending', phrases: ['trending', 'trending products'] },
    { destination: 'featured', phrases: ['featured', 'featured products'] },
    { destination: 'hot-sale', phrases: ['hot sale', 'sale products'] },
    { destination: 'checkout', phrases: ['checkout'] },
    { destination: 'favorites', phrases: ['favorites', 'favourites', 'saved products'] },
    { destination: 'cart', phrases: ['shopping cart', 'cart', 'basket'] },
    { destination: 'shop', phrases: ['shop', 'store', 'all products'] },
    { destination: 'home', phrases: ['home', 'homepage'] },
  ];
  const directDestination = destinations
    .flatMap(({ destination, phrases }) => phrases
      .filter((phrase) => containsCatalogPhrase(text, phrase))
      .map((phrase) => ({ destination, phrase })))
    .sort((first, second) => second.phrase.length - first.phrase.length)[0];
  if (directDestination) {
    return { toolName: 'navigate_to', args: { destination: directDestination.destination } };
  }

  const candidates = [];
  for (const department of departments) {
    const departmentNames = [
      department.name,
      department.slug,
      ...[...departmentAliases.entries()]
        .filter(([, slug]) => slug === department.slug)
        .map(([alias]) => alias),
    ];
    for (const name of departmentNames) {
      if (containsCatalogPhrase(text, name)) {
        candidates.push({
          level: 'department',
          phrase: name,
          args: { category: department.name },
          path: `/departments/${encodeURIComponent(department.slug)}`,
        });
      }
    }
    for (const subcategory of department.subcategories || []) {
      for (const name of [subcategory.name, subcategory.slug]) {
        if (containsCatalogPhrase(text, name)) {
          candidates.push({
            level: 'subcategory',
            phrase: name,
            args: { category: subcategory.name, department: department.name },
            path: `/departments/${encodeURIComponent(department.slug)}/${encodeURIComponent(subcategory.slug)}`,
          });
        }
      }
    }
  }

  if (!candidates.length) return null;
  const preferredAreSubcategories = candidates.some((candidate) => candidate.level === 'subcategory');
  let preferredCandidates = preferredAreSubcategories
    ? candidates.filter((candidate) => candidate.level === 'subcategory')
    : candidates;
  const mentionedDepartments = departments.filter((department) => (
    [department.name, department.slug, ...[...departmentAliases.entries()]
      .filter(([, slug]) => slug === department.slug)
      .map(([alias]) => alias)]
      .some((name) => containsCatalogPhrase(text, name))
  ));
  if (preferredAreSubcategories && mentionedDepartments.length === 1 && preferredCandidates.length) {
    const departmentNames = new Set([
      normalizeCatalogName(mentionedDepartments[0].name),
      normalizeCatalogName(mentionedDepartments[0].slug),
    ]);
    preferredCandidates = preferredCandidates.filter((candidate) => (
      departmentNames.has(normalizeCatalogName(candidate.args.department))
      || mentionedDepartments.some((department) => (
        normalizeCatalogName(candidate.args.department) === normalizeCatalogName(department.name)
      ))
    ));
  }
  preferredCandidates.sort((first, second) => second.phrase.length - first.phrase.length);
  const longestPhrase = normalizeCatalogName(preferredCandidates[0].phrase);
  const matches = [...new Map(
    preferredCandidates
      .filter((candidate) => normalizeCatalogName(candidate.phrase).length === longestPhrase.length)
      .map((candidate) => [candidate.path, candidate]),
  ).values()];
  if (matches.length > 1) {
    return { ambiguous: matches.map(({ args, path }) => ({ ...args, path })) };
  }
  return { toolName: 'open_category', args: matches[0].args };
};

export const resolveCatalogCategory = (departments, category, departmentHint = '') => {
  const requestedCategory = normalizeCatalogName(category)
  const requestedDepartment = normalizeCatalogName(departmentHint)
  if (!requestedCategory) return null

  const department = departments.find((entry) => {
    const names = [entry.name, entry.slug].map(normalizeCatalogName)
    return names.includes(requestedDepartment)
      || departmentAliases.get(requestedDepartment) === entry.slug
  })
  const matchingDepartment = departments.find((entry) => {
    const names = [entry.name, entry.slug].map(normalizeCatalogName)
    return names.includes(requestedCategory)
      || departmentAliases.get(requestedCategory) === entry.slug
  })
  if (matchingDepartment) {
    return { type: 'department', path: `/departments/${encodeURIComponent(matchingDepartment.slug)}`, department: matchingDepartment }
  }

  const matches = departments.flatMap((entry) => (
    (!department || entry.slug === department.slug ? entry.subcategories || [] : [])
      .filter((item) => [item.name, item.slug].some((name) => normalizeCatalogName(name) === requestedCategory))
      .map((subcategory) => ({ type: 'subcategory', path: `/departments/${encodeURIComponent(entry.slug)}/${encodeURIComponent(subcategory.slug)}`, department: entry, subcategory }))
  ))
  if (matches.length === 1) return matches[0]
  if (matches.length > 1) return { type: 'ambiguous', matches }
  return null
}

export const buildCatalogSearchParams = (filters = {}) => {
  const params = new URLSearchParams()
  const stringKeys = ['query', 'category', 'department', 'size', 'color']
  stringKeys.forEach((key) => {
    if (typeof filters[key] === 'string' && filters[key].trim()) {
      params.set(key === 'query' ? 'search' : key, filters[key].trim().slice(0, key === 'query' ? 120 : 80))
    }
  })
  ;['minPrice', 'maxPrice'].forEach((key) => {
    const value = Number(filters[key])
    if (filters[key] !== undefined && Number.isFinite(value) && value >= 0) params.set(key, String(value))
  })
  if (filters.inStock === true) params.set('inStock', 'true')
  if (filters.featured === true) params.set('featured', 'true')
  if (typeof filters.sort === 'string' && ['featured', 'newest', 'price-low', 'price-high'].includes(filters.sort)) {
    params.set('sort', filters.sort)
  }
  return params
}

export const createToolSuccess = (affectedResource, resultingState, details = {}) => ({
  success: true,
  failure: false,
  reason: null,
  affectedResource,
  resultingState,
  ...details,
})
