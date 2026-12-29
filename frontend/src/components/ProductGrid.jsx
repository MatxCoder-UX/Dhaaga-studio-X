import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatPrice, getProducts, getTopSellingProducts, getTrendingProducts } from '../lib/api'
import { getSalePrice, isSaleActive, useSaleClock } from '../lib/sales'
import { getPaginationItems } from '../lib/pagination'
import ProductCard from './ProductCard'

const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
]

const ProductGrid = ({
  onBuyNow,
  departmentSlug,
  allowedCategories,
  eyebrow = 'Browse our collections',
  heading = 'Choose your collection.',
  description = 'Comfortable fits, wearable colours and easy everyday essentials, thoughtfully selected for your wardrobe.',
  showCategoryFilters = true,
  showPriceFilter = false,
  showSort = true,
  onlyHotSale = false,
  onlyFeatured = false,
  onlyTopSelling = false,
  onlyTrending = false,
  onlyNewArrivals = false,
  showSalesCount = false,
  maxProducts,
  hideWhenEmpty = false,
  viewAllPath,
  sectionId = 'shop',
  emptyTitle = 'No pieces found',
  emptyDescription = 'Try a different search or category.',
}) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const searchParamString = searchParams.toString()
  const initialParams = new URLSearchParams(searchParamString)
  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchDraft, setSearchDraft] = useState(initialParams.get('search') || '')
  const [category, setCategory] = useState(initialParams.get('category') || 'All')
  const [sort, setSort] = useState(initialParams.get('sort') || 'featured')
  const [minimumPrice, setMinimumPrice] = useState(Number(initialParams.get('minPrice')) || 500)
  const [page, setPage] = useState(Math.max(1, Number(initialParams.get('page')) || 1))
  const [sortOpen, setSortOpen] = useState(false)
  const sectionRef = useRef(null)
  const searchUpdateTimer = useRef(null)
  const saleNow = useSaleClock(products, 10_000)
  const search = searchParams.get('search') || ''
  const minimumFilter = searchParams.has('minPrice') ? Number(searchParams.get('minPrice')) : showPriceFilter ? minimumPrice : null
  const maximumFilter = searchParams.has('maxPrice') ? Number(searchParams.get('maxPrice')) : null
  const selectedColor = searchParams.get('color') || ''
  const selectedSize = searchParams.get('size') || ''
  const inStockOnly = searchParams.get('inStock') === 'true'
  const pageSize = 12

  useEffect(() => {
    const params = new URLSearchParams(searchParamString)
    setCategory(params.get('category') || 'All')
    setSort(sortOptions.some(({ value }) => value === params.get('sort')) ? params.get('sort') : 'featured')
    setMinimumPrice(Number(params.get('minPrice')) || 500)
    setPage(Math.max(1, Number(params.get('page')) || 1))
  }, [searchParamString])

  useEffect(() => {
    setSearchDraft(search)
  }, [search])

  useEffect(() => () => window.clearTimeout(searchUpdateTimer.current), [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const filters = Object.fromEntries(new URLSearchParams(searchParamString))
    if (onlyFeatured) filters.featured = true
    if (onlyNewArrivals) filters.sort = 'newest'
    const productRequest = onlyTopSelling
      ? getTopSellingProducts(filters, { signal: controller.signal })
      : onlyTrending
        ? getTrendingProducts(filters, { signal: controller.signal })
        : getProducts(filters, { signal: controller.signal })
    productRequest
      .then((items) => {
        if (active) setProducts(items)
      })
      .catch((requestError) => {
        if (active) {
          console.error('Unable to load storefront products:', requestError)
          setError('Our collection is temporarily unavailable. Please try again shortly.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [onlyFeatured, onlyNewArrivals, onlyTopSelling, onlyTrending, searchParamString])

  const categories = useMemo(
    () => [
      'All',
      ...new Set(products
        .filter((product) => (
          (!departmentSlug || product.department === departmentSlug)
          && (!allowedCategories || allowedCategories.includes(product.category))
        ))
        .map((product) => product.category)),
    ],
    [allowedCategories, departmentSlug, products],
  )
  const maximumAvailablePrice = useMemo(() => Math.max(500, ...products
    .filter((product) => (
      (!departmentSlug || product.department === departmentSlug)
      &&
      (!allowedCategories || allowedCategories.includes(product.category))
      && (category === 'All' || product.category === category)
    ))
    .map((product) => Math.ceil(getSalePrice(product, saleNow) / 500) * 500)), [
    allowedCategories,
    category,
    departmentSlug,
    products,
    saleNow,
  ])

  const visibleProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const filtered = products.filter((product) => {
      const inCollection = (!departmentSlug || product.department === departmentSlug)
        && (!allowedCategories || allowedCategories.includes(product.category))
      const matchesCategory = category === 'All' || product.category === category
      const matchesPrice = (minimumFilter === null || getSalePrice(product, saleNow) >= minimumFilter)
        && (maximumFilter === null || getSalePrice(product, saleNow) <= maximumFilter)
      const matchesColor = !selectedColor || product.colors?.some((color) => (
        color.isAvailable !== false && color.name.toLowerCase() === selectedColor.toLowerCase()
      ))
      const matchesSize = !selectedSize || product.sizes?.some((size) => size.toLowerCase() === selectedSize.toLowerCase())
      const matchesStock = !inStockOnly || product.stock > 0
      const matchesSale = !onlyHotSale || isSaleActive(product, saleNow)
      const matchesFeatured = !onlyFeatured || product.isFeatured
      const matchesSearch = !normalizedSearch
        || `${product.name} ${product.description} ${product.department} ${product.category} ${product.brand}`.toLowerCase().includes(normalizedSearch)
      return inCollection && matchesCategory && matchesPrice && matchesColor && matchesSize && matchesStock && matchesSale && matchesFeatured && matchesSearch
    })
    if (onlyTopSelling || onlyTrending) {
      filtered.sort((a, b) => (b.unitsSold || 0) - (a.unitsSold || 0))
    } else if (onlyHotSale || onlyFeatured) {
      filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0) || new Date(b.createdAt) - new Date(a.createdAt))
    } else if (onlyNewArrivals) {
      filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    } else {
      if (sort === 'price-low') filtered.sort((a, b) => getSalePrice(a, saleNow) - getSalePrice(b, saleNow))
      if (sort === 'price-high') filtered.sort((a, b) => getSalePrice(b, saleNow) - getSalePrice(a, saleNow))
      if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      if (sort === 'featured') filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    }
    return maxProducts ? filtered.slice(0, maxProducts) : filtered
  }, [allowedCategories, category, departmentSlug, inStockOnly, maxProducts, maximumFilter, minimumFilter, onlyFeatured, onlyHotSale, onlyTopSelling, onlyTrending, onlyNewArrivals, products, saleNow, search, selectedColor, selectedSize, sort])

  const pageCount = Math.ceil(visibleProducts.length / pageSize)
  const currentPage = Math.min(page, Math.max(1, pageCount))
  const pageProducts = visibleProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const updateSearchParams = (updates) => {
    const next = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key)
      else next.set(key, String(value))
    })
    setSearchParams(next, { replace: true })
  }

  const updateSearch = (event) => {
    const value = event.target.value
    setSearchDraft(value)
    window.clearTimeout(searchUpdateTimer.current)
    searchUpdateTimer.current = window.setTimeout(() => {
      updateSearchParams({ search: value.trim(), page: 1 })
      setPage(1)
    }, 250)
  }

  const changePage = (nextPage) => {
    const safePage = Math.max(1, Math.min(pageCount, nextPage))
    setPage(safePage)
    updateSearchParams({ page: safePage })
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    const handleAgentGridAction = (event) => {
      const { action, value, respond } = event.detail || {}
      let result = { success: false, reason: 'The requested listing action is not available on this page.' }
      if (action === 'sort' && sortOptions.some((option) => option.value === value) && showSort) {
        setSort(value)
        setPage(1)
        updateSearchParams({ sort: value, page: 1 })
        result = { success: true, sort: value }
      } else if (action === 'category' && categories.includes(value) && showCategoryFilters) {
        setCategory(value)
        setPage(1)
        updateSearchParams({ category: value === 'All' ? '' : value, page: 1 })
        result = { success: true, category: value }
      } else if (action === 'page' && Number.isInteger(value) && value >= 1 && value <= pageCount) {
        changePage(value)
        result = { success: true, page: value }
      } else if (action === 'clear_filters') {
        setCategory('All')
        setSort('featured')
        setMinimumPrice(500)
        setPage(1)
        updateSearchParams({ category: '', sort: '', minPrice: '', maxPrice: '', color: '', size: '', inStock: '', page: 1 })
        result = { success: true, filtersCleared: true }
      }
      respond?.(result)
    }
    window.addEventListener('alpha-matx-grid-action', handleAgentGridAction)
    return () => window.removeEventListener('alpha-matx-grid-action', handleAgentGridAction)
  }, [categories, pageCount, searchParams, showCategoryFilters, showSort])

  if (hideWhenEmpty && !isLoading && !error && visibleProducts.length === 0) return null

  return (
    <section ref={sectionRef} className="shop-section" id={sectionId} data-agent-scroll="product-listing">
      <div className="shop-heading shop-heading-simple">
        <div className="shop-heading-copy">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2>{heading}</h2>
        </div>
        <div className="shop-heading-aside">
          {description && <p>{description}</p>}
          {viewAllPath && (
            <Link className="shop-heading-view-all" to={viewAllPath}>Explore all <ArrowUpRight size={15} /></Link>
          )}
        </div>
      </div>

      <div className="shop-toolbar">
        {showCategoryFilters && (
          <div className="category-filters" aria-label="Filter products by category">
            <SlidersHorizontal size={17} />
            {categories.map((item) => (
              <button key={item} type="button" className={category === item ? 'category-chip active' : 'category-chip'} onClick={() => { setCategory(item); setMinimumPrice(500); setPage(1); updateSearchParams({ category: item === 'All' ? '' : item, minPrice: '', page: 1 }) }}>
                {item}
              </button>
            ))}
          </div>
        )}
        <div className="shop-tools">
          {showPriceFilter && (
            <div className="price-range-filter" aria-label="Filter products by minimum price">
              <label>
                <span>Minimum price <strong>{formatPrice(minimumPrice)}</strong></span>
                <input
                  type="range"
                  min="500"
                  max={maximumAvailablePrice}
                  step="500"
                  value={minimumPrice}
                  aria-label="Minimum price"
                  onChange={(event) => { const value = Number(event.target.value); setMinimumPrice(value); setPage(1); updateSearchParams({ minPrice: value, page: 1 }) }}
                />
              </label>
            </div>
          )}
          <label className="grid-search">
            <Search size={16} />
            <input value={searchDraft} onChange={updateSearch} placeholder="Find a piece" aria-label="Search collection" />
          </label>
          {showSort && (
            <div
              className={`sort-control sort-control-custom${sortOpen ? ' is-open' : ''}`}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setSortOpen(false)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setSortOpen(false)
              }}
            >
              <button
                className="sort-trigger"
                type="button"
                aria-label={`Sort products: ${sortOptions.find((option) => option.value === sort)?.label}`}
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                aria-controls={`${sectionId}-sort-options`}
                onClick={() => setSortOpen((open) => !open)}
              >
                <span>{sortOptions.find((option) => option.value === sort)?.label}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              <div className="sort-options" id={`${sectionId}-sort-options`} role="listbox" aria-label="Sort products">
                {sortOptions.map((option) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={sort === option.value}
                    className={sort === option.value ? 'sort-option selected' : 'sort-option'}
                    key={option.value}
                    onClick={() => {
                      setSort(option.value)
                      setPage(1)
                      setSortOpen(false)
                      updateSearchParams({ sort: option.value, page: 1 })
                    }}
                  >
                    {option.label}
                    {sort === option.value && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="results-caption">
        <span>{isLoading ? 'Discovering the collection…' : `${visibleProducts.length} pieces`}</span>
        <span>Designed for everyday living</span>
      </div>

      {error && <div className="notice-box" role="alert">{error}</div>}
      {isLoading && <div className="product-grid">{Array.from({ length: 6 }, (_, index) => <div className="product-skeleton" key={index} />)}</div>}
      {!isLoading && !error && visibleProducts.length > 0 && (
        <div className="product-grid product-grid-collection">
          {pageProducts.map((product, index) => (
            <ProductCard
              key={product._id}
              product={product}
              onBuyNow={onBuyNow}
              now={saleNow}
              showSalesCount={showSalesCount}
              animationIndex={index}
            />
          ))}
        </div>
      )}
      {!isLoading && !error && visibleProducts.length === 0 && (
        <div className="empty-state"><Search size={25} /><h3>{emptyTitle}</h3><p>{emptyDescription}</p></div>
      )}
      {!isLoading && !error && pageCount > 1 && (
        <nav className="product-pagination" aria-label="Product pages">
          <button type="button" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>Previous</button>
          <div>
            {getPaginationItems(currentPage, pageCount).map((item) => (
              typeof item === 'number'
                ? (
                  <button
                    type="button"
                    key={item}
                    className={currentPage === item ? 'active' : ''}
                    aria-current={currentPage === item ? 'page' : undefined}
                    aria-label={`Page ${item}`}
                    onClick={() => changePage(item)}
                  >
                    {item}
                  </button>
                )
                : <span className="pagination-ellipsis" key={item} aria-hidden="true">…</span>
            ))}
          </div>
          <button type="button" disabled={currentPage === pageCount} onClick={() => changePage(currentPage + 1)}>Next</button>
        </nav>
      )}
    </section>
  )
}

export default memo(ProductGrid)
