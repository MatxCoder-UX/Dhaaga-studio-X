import { memo, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Heart, LogOut, Menu, Package, Search, Settings, ShieldCheck, ShoppingBag, UserRound, X } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import useAuth from '../context/useAuth'
import { useCart } from '../context/useCart'
import useWishlist from '../context/useWishlist'
import { apiRequest, formatPrice, getProductCategories, resolveMediaUrl } from '../lib/api'
import { getSalePrice, useSaleClock } from '../lib/sales'
import AuthTransition from './AuthTransition'
import BrandLogo from './BrandLogo'
import FeedbackMessage from './FeedbackMessage'

const SiteHeader = () => {
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [productsOpen, setProductsOpen] = useState(false)
  const [activeDepartmentSlug, setActiveDepartmentSlug] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchResults, setSearchResults] = useState([])
  const [departments, setDepartments] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [couponOffers, setCouponOffers] = useState([])
  const [signOutActive, setSignOutActive] = useState(false)
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { itemCount } = useCart()
  const { savedProductIds } = useWishlist()
  const saleNow = useSaleClock(searchResults)

  useEffect(() => {
    const handleAgentSiteAction = async (event) => {
      const { action, respond } = event.detail || {}
      if (action === 'open_menu') setMenuOpen(true)
      else if (action === 'close_menu') {
        setMenuOpen(false)
        setProductsOpen(false)
        setActiveDepartmentSlug('')
        setAccountOpen(false)
        setSearchOpen(false)
      } else if (action === 'open_search') {
        setMenuOpen(false)
        setSearchOpen(true)
      } else {
        respond?.({ success: false, reason: 'That site-header action is not available.' })
        return
      }
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      respond?.({
        success: true,
        action,
        resultingState: { menuOpen: action === 'open_menu', searchOpen: action === 'open_search' },
      })
    }
    window.addEventListener('alpha-matx-site-action', handleAgentSiteAction)
    return () => window.removeEventListener('alpha-matx-site-action', handleAgentSiteAction)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/coupons/active', { signal: controller.signal })
      .then((coupons) => setCouponOffers(coupons.filter((coupon) => !coupon.productIds?.length)))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          console.error('Unable to load public coupon offers:', requestError)
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    let active = true
    getProductCategories()
      .then((items) => {
        if (active) setDepartments(items)
      })
      .catch((requestError) => {
        if (active) {
          console.error('Unable to load product departments:', requestError)
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const query = search.trim()
    if (!query) return undefined

    const controller = new AbortController()
    let active = true
    const timerId = window.setTimeout(() => {
      apiRequest(`/products?search=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((products) => {
          if (active) setSearchResults(products.slice(0, 5))
        })
        .catch((requestError) => {
          if (active && requestError.name !== 'AbortError') setSearchError(requestError.message)
        })
        .finally(() => {
          if (active) setSearchLoading(false)
        })
    }, 220)

    return () => {
      active = false
      window.clearTimeout(timerId)
      controller.abort()
    }
  }, [search])

  const closeMenus = () => {
    setMenuOpen(false)
    setProductsOpen(false)
    setActiveDepartmentSlug('')
    setAccountOpen(false)
    setSearchOpen(false)
  }

  const openDepartments = () => {
    setProductsOpen(true)
    setActiveDepartmentSlug((activeSlug) => activeSlug || departments[0]?.slug || '')
  }

  const closeDepartments = () => {
    setProductsOpen(false)
    setActiveDepartmentSlug('')
  }

  const signOut = () => {
    setSignOutActive(true)
    closeMenus()
    window.setTimeout(() => {
      logout()
      navigate('/')
    }, 3000)
  }

  const submitSearch = (event) => {
    event.preventDefault()
    navigate(`/?search=${encodeURIComponent(search.trim())}#shop`)
    closeMenus()
  }

  const navLinks = (
    <>
      <NavLink to="/" end onClick={closeMenus}>Home</NavLink>
      <div
        className={`product-nav-menu${productsOpen ? ' open' : ''}`}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') openDepartments()
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') closeDepartments()
        }}
        onFocus={openDepartments}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) closeDepartments()
        }}
      >
        <button className="product-nav-trigger" type="button" aria-expanded={productsOpen} onClick={openDepartments}>
          <Package size={16} /> Departments <ChevronDown size={14} />
        </button>
        <div className="product-dropdown-menu">
          <div className="product-dropdown-departments" aria-label="Departments">
            {departments.map((department, index) => (
              <button
                className={`product-dropdown-department${activeDepartmentSlug === department.slug ? ' active' : ''}`}
                type="button"
                aria-expanded={activeDepartmentSlug === department.slug}
                onMouseEnter={() => setActiveDepartmentSlug(department.slug)}
                onFocus={() => setActiveDepartmentSlug(department.slug)}
                onClick={() => setActiveDepartmentSlug(department.slug)}
                style={{ '--department-delay': `${index * 35}ms` }}
                key={department.slug}
              >
                <span>{department.name}<small>{department.subcategories.length} categories</small></span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
          {departments.filter(({ slug }) => slug === (activeDepartmentSlug || departments[0]?.slug)).map((department) => (
            <section className="product-dropdown-subcategories" aria-label={`${department.name} categories`} key={department.slug}>
              <div className="product-dropdown-subcategories-heading">
                <span>Browse {department.name}</span>
                <Link to={`/departments/${department.slug}`} onClick={closeMenus}>View all</Link>
              </div>
              <div className="product-dropdown-subcategory-grid">
                {department.subcategories.map((subcategory) => (
                  <Link to={`/departments/${department.slug}/${subcategory.slug}`} onClick={closeMenus} key={subcategory.slug}>
                    {subcategory.name}<ChevronRight size={14} />
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <Link to="/#shop" onClick={closeMenus}>Shop</Link>
      <Link to="/contact" onClick={closeMenus}>Customer care</Link>
      <NavLink to="/contact" onClick={closeMenus}>Contact</NavLink>
      <Link to="/terms" onClick={closeMenus}>Terms & Conditions</Link>
    </>
  )

  return (
    <>
      <AuthTransition mode="signout" active={signOutActive} />
      <div className={couponOffers.length ? 'announcement announcement-promotions' : 'announcement'}>
        {couponOffers.length
          ? <><span>Use a code at checkout:</span>{couponOffers.map((coupon) => <span className="announcement-coupon" key={coupon.code}><strong>{coupon.code}</strong> · {coupon.discountPercent}% off</span>)}<span>Free delivery over Rs 15,000</span></>
          : 'A little something for your next fit. Free delivery on orders over Rs 15,000.'}
      </div>
      <header className="site-header">
        <div className="header-main">
          <button className="icon-button mobile-menu-button" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <Link className="brand-logo-link" to="/" aria-label="Dhaaga Studio homepage"><BrandLogo /></Link>
          <nav className="desktop-nav" aria-label="Main navigation">{navLinks}</nav>
          <div className="header-actions">
            <form
              className="header-search"
              onSubmit={submitSearch}
              onFocus={() => setSearchOpen(true)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false)
              }}
            >
              <input
                aria-label="Search products"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setSearchOpen(true)
                  setSearchError('')
                  setSearchLoading(Boolean(event.target.value.trim()))
                  if (!event.target.value.trim()) setSearchResults([])
                }}
                placeholder="Search..."
                aria-expanded={searchOpen}
                aria-controls="header-search-results"
              />
              <button className="icon-button" type="submit" aria-label="Search"><Search size={19} /></button>
              {searchOpen && (
                <div className="header-search-results" id="header-search-results" role="status">
                  {!search.trim() && <p>Start typing to search products.</p>}
                  {searchLoading && search.trim() && <p>Searching products…</p>}
                  {searchError && <FeedbackMessage message={searchError} onDismiss={() => setSearchError('')} className="search-error" />}
                  {!searchLoading && !searchError && search.trim() && searchResults.length === 0 && <p>No matching products found. Try another search.</p>}
                  {!searchLoading && !searchError && search.trim() && searchResults.map((product) => (
                    <Link
                      className="search-result-item"
                      to={`/products/${product.slug}`}
                      key={product._id}
                      onClick={() => { setSearch(''); setSearchOpen(false) }}
                    >
                      <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                      <span><strong>{product.name}</strong><small>{product.category}</small></span>
                      <b>{formatPrice(getSalePrice(product, saleNow))}</b>
                    </Link>
                  ))}
                  {!searchLoading && !searchError && search.trim() && searchResults.length > 0 && (
                    <button className="search-all-results" type="submit">See all matching products</button>
                  )}
                </div>
              )}
            </form>
            {user ? (
              <div
                className={`account-menu${accountOpen ? ' open' : ''}`}
                onMouseEnter={() => setAccountOpen(true)}
                onMouseLeave={() => setAccountOpen(false)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false)
                }}
              >
                <button className="account-menu-trigger" type="button" aria-haspopup="true" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}>
                  <UserRound size={18} /><span className="account-name">{user.name}</span><ChevronDown size={14} />
                </button>
                <div className="account-dropdown">
                  <div className="account-dropdown-user">
                    <span className="account-avatar">{user.avatarUrl ? <img src={resolveMediaUrl(user.avatarUrl)} alt="" /> : user.name?.slice(0, 1).toUpperCase()}</span>
                    <strong>{user.name}</strong><small>{user.email}</small><span>
                      {user.role === 'admin'
                        ? 'Administrator · Code 1'
                        : user.accountType === 'seller'
                          ? 'Seller / Supplier · Code 3'
                          : 'Customer · Code 2'}
                    </span>
                  </div>
                  <Link to="/settings/profile" onClick={closeMenus}><Settings size={15} /> Profile settings</Link>
                  <Link to="/orders" onClick={closeMenus}><ShoppingBag size={15} /> My orders</Link>
                  {user.role !== 'admin' && user.accountType === 'seller' && <Link to="/seller" onClick={closeMenus}><Package size={15} /> Seller dashboard</Link>}
                  {user.role === 'admin' && <Link to="/admin" onClick={closeMenus}><ShieldCheck size={15} /> Admin dashboard</Link>}
                  <button className="account-signout" type="button" onClick={signOut}><LogOut size={15} /> Sign out</button>
                </div>
              </div>
            ) : (
              <Link className="icon-button account-link" to="/login" aria-label="Sign in"><UserRound size={19} /><span>Sign in</span></Link>
            )}
            <Link
              className="icon-button wishlist-link"
              to="/favorites"
              aria-label={`Favorites with ${savedProductIds.length} saved products`}
              title="Favorites"
            >
              <Heart size={20} />
              {savedProductIds.length > 0 && <span className="wishlist-count">{savedProductIds.length > 99 ? '99+' : savedProductIds.length}</span>}
            </Link>
            <Link className="icon-button bag-link" to="/cart" aria-label={`Shopping cart with ${itemCount} items`} title="Shopping cart">
              <ShoppingBag size={20} />
              {itemCount > 0 && <span className="cart-count">{itemCount > 99 ? '99+' : itemCount}</span>}
            </Link>
          </div>
        </div>
        {menuOpen && <nav className="mobile-nav" aria-label="Mobile navigation">{navLinks}</nav>}
      </header>
    </>
  )
}

export default memo(SiteHeader)
