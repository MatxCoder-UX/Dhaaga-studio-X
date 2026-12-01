import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, ArrowUpRight, Check, ChevronDown, Flame, Search, SlidersHorizontal, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest, formatPrice } from '../lib/api'
import { getSalePrice, isSaleActive, useSaleClock } from '../lib/sales'
import { getPaginationItems } from '../lib/pagination'
import BrandLogo from './BrandLogo'
import ProductCard from './ProductCard'

const tickerMessages = {
  sale: ['HOT SALE', 'Limited-time prices', 'A little more style for less', 'Shop the sale before it ends'],
  recommended: ['MOST RECOMMENDED', 'Hand-picked favourites', 'Curated for your everyday', 'Everyday pieces worth loving'],
  collection: ['THE COLLECTION', 'Made for your everyday', 'Find your next favourite', 'Thoughtfully selected in Pakistan'],
}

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
  onlyHotSale = false,
  onlyFeatured = false,
  maxProducts,
  hideWhenEmpty = false,
  viewAllPath,
  promoType,
  tickerType = 'collection',
  sectionId = 'shop',
  emptyTitle = 'No pieces found',
  emptyDescription = 'Try a different search or category.',
}) => {
  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('featured')
  const [minimumPrice, setMinimumPrice] = useState(500)
  const [page, setPage] = useState(1)
  const [expandedCard, setExpandedCard] = useState(null)
  const [sortOpen, setSortOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const sectionRef = useRef(null)
  const saleNow = useSaleClock(products)
  const search = searchParams.get('search') || ''
  const pageSize = 12
  const tickerItems = tickerMessages[tickerType] || tickerMessages.collection
  const broadcastType = promoType || (tickerType === 'sale' || tickerType === 'recommended' ? tickerType : 'collection')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/products', { signal: controller.signal })
      .then(setProducts)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [])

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
  const maximumAvailablePrice = Math.max(500, ...products
    .filter((product) => (
      (!departmentSlug || product.department === departmentSlug)
      &&
      (!allowedCategories || allowedCategories.includes(product.category))
      && (category === 'All' || product.category === category)
    ))
    .map((product) => Math.ceil(getSalePrice(product, saleNow) / 500) * 500))

  const visibleProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const filtered = products.filter((product) => {
      const inCollection = (!departmentSlug || product.department === departmentSlug)
        && (!allowedCategories || allowedCategories.includes(product.category))
      const matchesCategory = category === 'All' || product.category === category
      const matchesPrice = !showPriceFilter || getSalePrice(product, saleNow) >= minimumPrice
      const matchesSale = !onlyHotSale || isSaleActive(product, saleNow)
      const matchesFeatured = !onlyFeatured || product.isFeatured
      const matchesSearch = !normalizedSearch
        || `${product.name} ${product.description} ${product.department} ${product.category} ${product.brand}`.toLowerCase().includes(normalizedSearch)
      return inCollection && matchesCategory && matchesPrice && matchesSale && matchesFeatured && matchesSearch
    })
    if (onlyHotSale || onlyFeatured) {
      filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0) || new Date(b.createdAt) - new Date(a.createdAt))
    } else {
      if (sort === 'price-low') filtered.sort((a, b) => getSalePrice(a, saleNow) - getSalePrice(b, saleNow))
      if (sort === 'price-high') filtered.sort((a, b) => getSalePrice(b, saleNow) - getSalePrice(a, saleNow))
      if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      if (sort === 'featured') filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    }
    return maxProducts ? filtered.slice(0, maxProducts) : filtered
  }, [allowedCategories, category, departmentSlug, maxProducts, minimumPrice, onlyFeatured, onlyHotSale, products, saleNow, search, showPriceFilter, sort])

  const pageCount = Math.ceil(visibleProducts.length / pageSize)
  const currentPage = Math.min(page, Math.max(1, pageCount))
  const pageProducts = visibleProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const getExpandedCardLayout = (index) => {
    const columnCount = window.matchMedia('(min-width: 1001px)').matches ? 4 : 3
    const column = index % columnCount
    const opensLeft = column === columnCount - 1
    const adjacentIndex = opensLeft ? index - 1 : index + 1
    const sameRow = Math.floor(adjacentIndex / columnCount) === Math.floor(index / columnCount)

    return {
      direction: opensLeft ? 'left' : 'right',
      hiddenIndex: sameRow && adjacentIndex >= 0 && adjacentIndex < pageProducts.length ? adjacentIndex : null,
    }
  }

  const updateSearch = (event) => {
    const value = event.target.value
    const next = new URLSearchParams(searchParams)
    if (value.trim()) next.set('search', value.trim())
    else next.delete('search')
    setSearchParams(next, { replace: true })
    setPage(1)
  }

  const changePage = (nextPage) => {
    setPage(nextPage)
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (hideWhenEmpty && !isLoading && !error && visibleProducts.length === 0) return null

  return (
    <section ref={sectionRef} className={`shop-section${broadcastType ? ` shop-section-${broadcastType}` : ''}`} id={sectionId}>
      <div className={`shop-ticker shop-ticker-${tickerType}`} aria-hidden="true">
        <div className="shop-ticker-track">
          {[0, 1].map((repeat) => (
            <div className="shop-ticker-set" key={repeat}>
              {tickerItems.map((message, index) => (
                <span key={message}>{message}<i>{index % 2 === 0 ? '✳' : '·'}</i></span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className={`shop-heading${broadcastType ? ' shop-heading-broadcast' : ''}`}>
        {broadcastType && (
          <div className={`shop-broadcast-strip shop-broadcast-strip-${broadcastType}`}>
            <span className="shop-broadcast-live"><i />{broadcastType === 'sale' ? 'LIVE' : broadcastType === 'recommended' ? 'EDIT' : 'SHOP'}</span>
            <span className="shop-broadcast-logo" aria-hidden="true"><BrandLogo compact /></span>
            <span className="shop-broadcast-feed">{tickerItems[1]}</span>
          </div>
        )}
        <div className="shop-heading-content">
          <div className="shop-heading-copy">
            <p className="eyebrow">{eyebrow}</p>
            <h2>{heading}</h2>
          </div>
          <div className="shop-heading-aside">
            <p>{description}</p>
            {viewAllPath && (
              <div className="shop-heading-promo">
                <span className="shop-promo-orbit" aria-hidden="true">
                  {promoType === 'sale' ? <Flame size={22} /> : <Sparkles size={22} />}
                </span>
                <Link to={viewAllPath}>Explore all <ArrowUpRight size={15} /></Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="shop-toolbar">
        {showCategoryFilters && (
          <div className="category-filters" aria-label="Filter products by category">
            <SlidersHorizontal size={17} />
            {categories.map((item) => (
              <button key={item} type="button" className={category === item ? 'category-chip active' : 'category-chip'} onClick={() => { setCategory(item); setMinimumPrice(500); setPage(1) }}>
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
                  onChange={(event) => { setMinimumPrice(Number(event.target.value)); setPage(1) }}
                />
              </label>
            </div>
          )}
          <label className="grid-search">
            <Search size={16} />
            <input value={search} onChange={updateSearch} placeholder="Find a piece" aria-label="Search collection" />
          </label>
          <div
            className={`sort-control sort-control-custom${sortOpen ? ' is-open' : ''}`}
            onMouseEnter={() => setSortOpen(true)}
            onMouseLeave={() => setSortOpen(false)}
            onFocus={() => setSortOpen(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSortOpen(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSortOpen(false)
            }}
          >
            <ArrowDownUp size={15} />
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
                  }}
                >
                  {option.label}
                  {sort === option.value && <Check size={14} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="results-caption">
        <span>{isLoading ? 'Discovering the collection…' : `${visibleProducts.length} pieces`}</span>
        <span>Designed for everyday living</span>
      </div>

      {error && <div className="notice-box" role="alert">{error} Make sure the backend and MongoDB are running.</div>}
      {isLoading && <div className="product-grid">{Array.from({ length: 6 }, (_, index) => <div className="product-skeleton" key={index} />)}</div>}
      {!isLoading && !error && visibleProducts.length > 0 && (
        <div className="product-grid product-grid-collection">
          {pageProducts.map((product, index) => {
            const layout = expandedCard?.index === index ? expandedCard : null
            return (
              <ProductCard
                key={product._id}
                product={product}
                onBuyNow={onBuyNow}
                now={saleNow}
                animationIndex={index}
                isExpanded={Boolean(layout)}
                isHidden={expandedCard?.hiddenIndex === index}
                expandDirection={layout?.direction}
                onExpand={() => {
                  if (window.matchMedia('(min-width: 701px)').matches) {
                    setExpandedCard({ index, ...getExpandedCardLayout(index) })
                  }
                }}
                onCollapse={() => setExpandedCard((current) => current?.index === index ? null : current)}
              />
            )
          })}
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

export default ProductGrid
