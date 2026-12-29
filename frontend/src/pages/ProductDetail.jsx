import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, Heart, Minus, PackageX, Plus, ShieldCheck, ShoppingBag, Sparkles, Star, Truck } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import SeoMetadata from '../components/SeoMetadata'
import FeedbackMessage from '../components/FeedbackMessage'
import useAuth from '../context/useAuth'
import { useCart } from '../context/useCart'
import useWishlist from '../context/useWishlist'
import { apiRequest, formatPrice, resolveMediaUrl } from '../lib/api'
import AppLoader from '../components/AppLoader'
import { formatSaleCountdown, getSalePrice, getSaleTimeRemaining, isSaleActive, isSaleScheduled, useSaleClock } from '../lib/sales'
import { createProductStructuredData } from '../lib/seo'

const ratingLabels = ['', 'Needs improvement', 'It was okay', 'Good', 'Very good', 'Loved it!']

const ProductDetail = () => {
  const { slug } = useParams()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const reviewOrderParam = searchParams.get('order') || ''
  const requestedColorName = searchParams.get('color') || ''
  const requestedSizeName = searchParams.get('size') || ''
  const requestedQuantity = Number(searchParams.get('quantity'))
  const requestedVariantKey = JSON.stringify([requestedColorName, requestedSizeName, requestedQuantity])
  const navigate = useNavigate()
  const { user } = useAuth()
  const { addToCart } = useCart()
  const { isFavorite, toggleFavorite: updateFavorite } = useWishlist()
  const [quantityState, setQuantityState] = useState({ slug: '', quantity: 1 })
  const [selectedGalleryImageState, setSelectedGalleryImageState] = useState({ slug: '', url: '' })
  const [selectedColorState, setSelectedColorState] = useState({ slug: '', name: '' })
  const [selectedSizeState, setSelectedSizeState] = useState({ slug: '', name: '' })
  const [colorIssue, setColorIssue] = useState({ slug: '', message: '' })
  const [sizeIssue, setSizeIssue] = useState({ slug: '', message: '' })
  const [cartNotice, setCartNotice] = useState({ slug: '', message: '' })
  const [favoriteError, setFavoriteError] = useState('')
  const [result, setResult] = useState({ slug: '', product: null, error: '' })
  const [couponOffers, setCouponOffers] = useState([])
  const [couponError, setCouponError] = useState('')
  const [reviews, setReviews] = useState([])
  const [reviewRating, setReviewRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewAccess, setReviewAccess] = useState({ requestKey: '', orderId: '', error: '' })
  const [reviewMessage, setReviewMessage] = useState('')
  const [submittedReviewFor, setSubmittedReviewFor] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const reviewSectionRef = useRef(null)
  const isLoading = result.slug !== slug
  const product = result.slug === slug ? result.product : null
  const userId = user?.id || user?._id || ''
  const quantity = quantityState.slug === slug && quantityState.searchKey === requestedVariantKey
    ? quantityState.quantity
    : Math.min(20, Math.max(1, Number.isInteger(requestedQuantity) ? requestedQuantity : 1))
  const selectedColorName = selectedColorState.slug === slug && selectedColorState.searchKey === requestedVariantKey
    ? selectedColorState.name
    : requestedColorName
  const selectedSizeName = selectedSizeState.slug === slug && selectedSizeState.searchKey === requestedVariantKey
    ? selectedSizeState.name
    : requestedSizeName
  const colorError = colorIssue.slug === slug ? colorIssue.message : ''
  const sizeError = sizeIssue.slug === slug ? sizeIssue.message : ''
  const cartMessage = cartNotice.slug === slug ? cartNotice.message : ''
  const reviewRequestKey = `${product?._id || ''}:${reviewOrderParam}:${userId}`
  const reviewEligibilityLoading = Boolean(userId && reviewAccess.requestKey !== reviewRequestKey)
  const reviewOrderId = reviewAccess.requestKey === reviewRequestKey ? reviewAccess.orderId : ''
  const reviewEligibilityError = reviewAccess.requestKey === reviewRequestKey ? reviewAccess.error : ''
  const error = result.slug === slug ? result.error : ''
  const isSaved = Boolean(product && isFavorite(product._id))
  const saleNow = useSaleClock(product ? [product] : [])
  const activeSale = isSaleActive(product, saleNow)
  const scheduledSale = isSaleScheduled(product, saleNow)
  const currentPrice = product ? getSalePrice(product, saleNow) : 0
  const productImage = product ? resolveMediaUrl(product.imageUrl) : ''
  const productStructuredData = useMemo(() => (
    product
      ? createProductStructuredData(product, {
        price: currentPrice,
        imageUrl: productImage,
        pathname: location.pathname,
      })
      : null
  ), [currentPrice, location.pathname, product, productImage])
  const compareAtPrice = activeSale ? product.price : product?.compareAtPrice
  const galleryImages = product
    ? [...new Set([product.imageUrl, ...(Array.isArray(product.images) ? product.images : [])].filter(Boolean))]
    : []
  const selectedGalleryImage = selectedGalleryImageState.slug === slug
    && galleryImages.includes(selectedGalleryImageState.url)
    ? selectedGalleryImageState.url
    : product?.imageUrl
  const averageRating = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : Number(product?.rating) || 0
  const selectedColorOption = product?.colors?.find((color) => (
    color.name === selectedColorName && color.isAvailable !== false
  )) || null
  const selectedSizeOption = product?.sizes?.find((size) => (
    size.toLowerCase() === selectedSizeName.toLowerCase()
  )) || ''
  const productAttributes = product ? [
    { label: 'Brand', value: product.brand || 'Not specified' },
    { label: 'Category', value: product.category || 'Not specified' },
    { label: 'Material', value: product.material || 'Not specified' },
    { label: 'Dimensions', value: product.dimensions || 'Not specified' },
    { label: 'Care', value: product.careInstructions || 'Follow the product label for care guidance.' },
    {
      label: 'Availability',
      value: product.stock > 0
        ? `${product.stock} ${product.stock === 1 ? 'piece' : 'pieces'} in stock`
        : 'Currently out of stock',
    },
  ] : []

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`/products/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then((loadedProduct) => setResult({ slug, product: loadedProduct, error: '' }))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setResult({ slug, product: null, error: requestError.message })
      })
    return () => controller.abort()
  }, [slug])

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/coupons/active', { signal: controller.signal })
      .then(setCouponOffers)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setCouponError(requestError.message)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!product?._id) return undefined
    const controller = new AbortController()
    apiRequest(`/reviews/product/${product._id}`, { signal: controller.signal })
      .then(setReviews)
      .catch(() => setReviews([]))
    return () => controller.abort()
  }, [product?._id])

  useEffect(() => {
    const handleAssistantVariant = async (event) => {
      const { size, color, quantity: requestedQuantityValue, respond } = event.detail || {}
      if (!product || !slug) {
        respond?.({ applied: false, reason: 'Open a product before selecting its variants.' })
        return
      }
      const sizeName = typeof size === 'string' ? size.trim() : ''
      const colorName = typeof color === 'string' ? color.trim() : ''
      const sizeOption = product.sizes?.find((option) => option.toLowerCase() === sizeName.toLowerCase())
      const colorOption = product.colors?.find((option) => (
        option.isAvailable !== false && option.name.toLowerCase() === colorName.toLowerCase()
      ))
      if (sizeName && !sizeOption) {
        respond?.({ applied: false, reason: 'That size is not available for this product.' })
        return
      }
      if (colorName && !colorOption) {
        respond?.({ applied: false, reason: 'That color is not available for this product.' })
        return
      }
      if (product.sizes?.length && !sizeName) {
        respond?.({ applied: false, reason: 'Choose an available size for this product.' })
        return
      }
      if (product.colors?.some((option) => option.isAvailable !== false) && !colorName) {
        respond?.({ applied: false, reason: 'Choose an available color for this product.' })
        return
      }
      const nextQuantity = Number.isInteger(requestedQuantityValue)
        ? Math.min(20, Math.max(1, requestedQuantityValue))
        : quantity
      setSelectedSizeState({ slug, name: sizeOption || '', searchKey: requestedVariantKey })
      setSelectedColorState({ slug, name: colorOption?.name || '', searchKey: requestedVariantKey })
      setQuantityState({ slug, quantity: nextQuantity, searchKey: requestedVariantKey })
      setSizeIssue({ slug: '', message: '' })
      setColorIssue({ slug: '', message: '' })
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      respond?.({
        applied: true,
        product: product.name,
        size: sizeOption || '',
        color: colorOption?.name || '',
        quantity: nextQuantity,
      })
    }
    window.addEventListener('alpha-matx-select-product-variant', handleAssistantVariant)
    return () => window.removeEventListener('alpha-matx-select-product-variant', handleAssistantVariant)
  }, [product, quantity, requestedVariantKey, slug])

  useEffect(() => {
    if (!product?._id || !userId) return undefined
    const controller = new AbortController()
    apiRequest('/orders/mine', { auth: true, signal: controller.signal })
      .then((orders) => {
        const deliveredOrder = orders.find((order) =>
          order.status === 'delivered'
          && (!reviewOrderParam || order._id === reviewOrderParam)
          && order.items.some((item) => String(item.product?._id || item.product) === String(product._id)),
        )
        setReviewAccess({ requestKey: reviewRequestKey, orderId: deliveredOrder?._id || '', error: '' })
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setReviewAccess({ requestKey: reviewRequestKey, orderId: '', error: requestError.message })
        }
      })
    return () => controller.abort()
  }, [product?._id, reviewOrderParam, reviewRequestKey, userId])

  useEffect(() => {
    if (location.hash !== '#reviews' || !product) return undefined
    const timerId = window.setTimeout(() => {
      reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
    return () => window.clearTimeout(timerId)
  }, [location.hash, product])

  const submitReview = async (event) => {
    event.preventDefault()
    setReviewError('')
    setReviewMessage('')
    setReviewSubmitting(true)
    try {
      const data = await apiRequest('/reviews', {
        method: 'POST',
        auth: true,
        body: {
          productId: product._id,
          orderId: reviewOrderId,
          rating: reviewRating,
          comment: reviewComment,
        },
      })
      setReviews((current) => [data.review, ...current])
      setReviewComment('')
      setReviewMessage(data.message)
      setSubmittedReviewFor(reviewRequestKey)
    } catch (requestError) {
      setReviewError(requestError.message)
    } finally {
      setReviewSubmitting(false)
    }
  }

  const availableCoupons = product
    ? couponOffers.filter((coupon) => (
      !coupon.productIds?.length
      || coupon.productIds.includes(product._id)
    ))
    : []
  const hasReviewedSelectedOrder = Boolean(user && reviewOrderId && reviews.some((review) => (
    String(review.user?._id || review.user) === String(userId)
    && String(review.order?._id || review.order) === String(reviewOrderId)
  )))
  const isReviewLink = location.hash === '#reviews' || Boolean(reviewOrderParam)

  const ensureOptionsSelected = () => {
    let isValid = true
    if (product.colors?.length && !selectedColorOption) {
      setColorIssue({ slug, message: 'Please choose an available color before continuing.' })
      isValid = false
    }
    if (product.sizes?.length && !selectedSizeOption) {
      setSizeIssue({ slug, message: 'Please choose an available size before continuing.' })
      isValid = false
    }
    return isValid
  }

  const buyNow = (couponCode = '') => {
    if (!ensureOptionsSelected()) return
    const checkoutParams = new URLSearchParams({
      product: product.slug,
      quantity: String(quantity),
    })
    if (selectedColorOption) checkoutParams.set('color', selectedColorOption.name)
    if (selectedSizeOption) checkoutParams.set('size', selectedSizeOption)
    if (couponCode) checkoutParams.set('coupon', couponCode)
    const checkoutPath = `/checkout?${checkoutParams.toString()}`
    navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
  }

  const toggleFavorite = () => {
    setFavoriteError(updateFavorite(product._id) ? '' : 'Favorites could not be updated in this browser.')
  }

  const addSelectedToCart = () => {
    if (!ensureOptionsSelected()) return
    const result = addToCart(product, quantity, selectedColorOption, selectedSizeOption)
    setCartNotice({ slug, message: result.message })
  }

  return (
    <StoreLayout>
      {product ? (
        <SeoMetadata
          title={product.seoTitle || `${product.name} | ${product.category || 'Everyday Essentials'} in Pakistan | Dhaaga Studio`}
          description={product.seoDescription || `${product.description || product.name} Shop online in Pakistan at Dhaaga Studio with available sizes, colours and cash-on-delivery options.`}
          keywords={`${product.name}, ${product.category || 'fashion'}, ${product.department || 'Pakistan fashion'}, buy online Pakistan, Dhaaga Studio, ${product.brand || 'clothing'}`}
          image={productImage}
          structuredData={productStructuredData}
          type="product"
        />
      ) : (
        <SeoMetadata
          title="Product | Dhaaga Studio"
          description="Discover everyday fashion and essentials at Dhaaga Studio."
          robots="noindex, nofollow"
        />
      )}
      <main className="detail-page">
        <Link className="back-link" to="/#shop"><ArrowLeft size={16} /> Back to collection</Link>
        {isLoading && <div className="detail-loading"><AppLoader label="Finding your piece" /></div>}
        {!isLoading && error && <div className="empty-state"><h2>We couldn&apos;t find that piece.</h2><p>{error}</p><Link className="primary-button" to="/">Browse the collection</Link></div>}
        {!isLoading && product && (
          <>
          <div className="product-detail-layout">
            <div className={galleryImages.length > 1 ? 'product-gallery' : 'product-gallery product-gallery-single'}>
              <div className="detail-image">
                <img src={resolveMediaUrl(selectedGalleryImage)} alt={product.name} onError={(event) => { event.currentTarget.style.visibility = 'hidden' }} />
                {product.stock < 1 && <span className="detail-out-of-stock">Out of stock</span>}
                {product.stock < 1 && <span className="out-of-stock-cross detail-out-of-stock-cross" aria-hidden="true"><i /><i /></span>}
                <span className="detail-image-caption">DHAAGA STUDIO / {product.category.toUpperCase()}</span>
                <button className={isSaved ? 'detail-favorite saved' : 'detail-favorite'} type="button" aria-pressed={isSaved} onClick={toggleFavorite}>
                  <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved to favorites' : 'Add to favorites'}
                </button>
              </div>
              {galleryImages.length > 1 && (
                <div className="detail-gallery-thumbnails" role="group" aria-label="More product images">
                  {galleryImages.map((imageUrl, index) => (
                    <button
                      className={selectedGalleryImage === imageUrl ? 'detail-gallery-thumbnail selected' : 'detail-gallery-thumbnail'}
                      key={`${imageUrl}-${index}`}
                      type="button"
                      aria-label={`View ${product.name}, image ${index + 1}`}
                      aria-pressed={selectedGalleryImage === imageUrl}
                      onClick={() => setSelectedGalleryImageState({ slug, url: imageUrl })}
                    >
                      <img src={resolveMediaUrl(imageUrl)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="detail-copy">
              <p className="eyebrow">{product.category} · {product.brand}</p>
              <h1>{product.name}</h1>
              <div className="detail-rating-summary">
                <span aria-label={`${averageRating.toFixed(1)} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < Math.round(averageRating) ? 'currentColor' : 'none'} />)}
                </span>
                <strong>{averageRating.toFixed(1)}</strong>
                <a href="#reviews">{reviews.length ? `${reviews.length} customer review${reviews.length === 1 ? '' : 's'}` : 'Customer reviews'}</a>
              </div>
              <p className="detail-price">{formatPrice(currentPrice)} {compareAtPrice > currentPrice && <del>{formatPrice(compareAtPrice)}</del>}</p>
              {activeSale && <p className="detail-sale-timer"><Clock3 size={14} /> Hot Sale · {product.saleDiscountPercent}% off · ends in {formatSaleCountdown(getSaleTimeRemaining(product.saleEndsAt, saleNow))}</p>}
              {scheduledSale && <p className="detail-sale-timer sale-upcoming-timer"><Clock3 size={14} /> {product.saleDiscountPercent}% off starts in {formatSaleCountdown(getSaleTimeRemaining(product.saleStartsAt, saleNow))}</p>}
              <p className="detail-description">{product.description}</p>
              <section className="product-detail-labels" aria-label="Key product details">
                <div className="product-detail-label-heading">
                  <p className="eyebrow">PRODUCT LABELS</p>
                  <h2>Details at a glance</h2>
                </div>
                <div className="product-detail-label-list">
                  {productAttributes.map(({ label, value }, index) => (
                    <div className="product-detail-label" key={label} style={{ '--detail-index': index }}>
                      <span className="product-detail-label-marker">{String(index + 1).padStart(2, '0')}</span>
                      <span className="product-detail-label-content">
                        <small>{label}</small>
                        <strong>{value}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              {product.colors?.length > 0 && (
                <section className="product-color-display" aria-label="Choose a product color">
                  <div className="product-color-display-heading">
                    <h2>Choose your color</h2>
                    <span>Required · Select one</span>
                  </div>
                  <div className="product-color-list" role="radiogroup" aria-label="Available colors">
                    {product.colors.map((color, index) => {
                      const isAvailable = color.isAvailable !== false
                      return (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={selectedColorName === color.name}
                          aria-label={`${color.name}, ${isAvailable ? 'available' : 'not available'}`}
                          disabled={!isAvailable}
                          className={[
                            'product-color-item',
                            isAvailable ? '' : 'unavailable',
                            selectedColorName === color.name ? 'selected' : '',
                          ].filter(Boolean).join(' ')}
                          key={color.name}
                          style={{ '--color-index': index }}
                          onClick={() => {
                            setSelectedColorState({ slug, searchKey: requestedVariantKey, name: color.name })
                            setColorIssue({ slug, message: '' })
                          }}
                        >
                          <span className="product-color-swatch" style={{ backgroundColor: color.hex }} aria-hidden="true" />
                          <span className="product-color-name">{color.name}</span>
                          <span className="product-color-status">
                            {isAvailable ? (selectedColorName === color.name ? 'Selected' : 'Available') : 'Not available'}
                          </span>
                          {selectedColorName === color.name && <Check className="product-color-check" size={13} aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                  {colorError && <FeedbackMessage message={colorError} onDismiss={() => setColorIssue({ slug, message: '' })} className="product-color-error" />}
                </section>
              )}
              {product.sizes?.length > 0 && (
                <fieldset className="product-size-display">
                  <legend>
                    <span>Choose your size</span>
                    <small>{selectedSizeOption ? `Selected: ${selectedSizeOption}` : 'Required · Select one'}</small>
                  </legend>
                  <div className="product-size-list" role="radiogroup" aria-label="Available sizes">
                    {product.sizes.map((size) => (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selectedSizeOption === size}
                        className={selectedSizeOption === size ? 'product-size-option selected' : 'product-size-option'}
                        key={size}
                        onClick={() => {
                          setSelectedSizeState({ slug, searchKey: requestedVariantKey, name: size })
                          setSizeIssue({ slug, message: '' })
                        }}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                  {sizeError && <FeedbackMessage message={sizeError} onDismiss={() => setSizeIssue({ slug, message: '' })} className="product-color-error" />}
                </fieldset>
              )}
              {availableCoupons.map((coupon) => (
                <div className="product-coupon-offer" key={coupon.code}>
                  <div className="coupon-marquee" aria-label={`${coupon.discountPercent}% discount coupon ${coupon.code}`}>
                    <div className="coupon-marquee-track">
                      {Array.from({ length: 4 }, (_, index) => (
                        <span key={index}>Special offer · {coupon.discountPercent}% off · Code {coupon.code} · </span>
                      ))}
                    </div>
                  </div>
                  <button type="button" onClick={() => buyNow(coupon.code)}>Apply this code <ArrowRight size={14} /></button>
                </div>
              ))}
              {couponError && <p className="coupon-offer-note" role="status">Coupon offers are temporarily unavailable.</p>}
              <div className="quantity-row">
                <span>Quantity</span>
                <div className="quantity-control">
                  <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantityState({ slug, searchKey: requestedVariantKey, quantity: quantity - 1 })}><Minus size={15} /></button>
                  <span>{quantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={quantity >= product.stock} onClick={() => setQuantityState({ slug, searchKey: requestedVariantKey, quantity: quantity + 1 })}><Plus size={15} /></button>
                </div>
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="detail-action-buttons">
                <button className="secondary-button add-detail-button" type="button" disabled={product.stock < 1} onClick={addSelectedToCart}>
                  {product.stock < 1 ? <PackageX size={16} /> : <ShoppingBag size={16} />} {product.stock < 1 ? 'Out of stock' : 'Add to cart'}
                </button>
                <button className="primary-button buy-detail-button" type="button" disabled={product.stock < 1} onClick={() => buyNow()}>
                {product.stock < 1 ? 'Unavailable' : 'Buy now'} {product.stock > 0 && <ArrowRight size={17} />}
                </button>
              </div>
              {cartMessage && <FeedbackMessage message={cartMessage} onDismiss={() => setCartNotice({ slug, message: '' })} variant="success" className="detail-cart-message">{cartMessage} <Link to="/cart">View cart</Link></FeedbackMessage>}
              {favoriteError && <FeedbackMessage message={favoriteError} onDismiss={() => setFavoriteError('')} />}
              <p className="login-note"><ShieldCheck size={15} /> Sign in is required to place an order.</p>
              <div className="detail-perks"><div><Truck size={18} /><span>Careful delivery</span></div><div><Check size={18} /><span>Quality checked</span></div></div>
            </div>
          </div>
          <section className="product-reviews" id="reviews" ref={reviewSectionRef}>
            <div className="product-reviews-heading">
              <div><p className="eyebrow">Customer reviews</p><h2>What people loved</h2></div>
              {reviews.length > 0 && (
                <div className="review-average">
                  <strong>{(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1)}</strong>
                  <span>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < Math.round(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) ? 'currentColor' : 'none'} />)}</span>
                  <small>{reviews.length} review{reviews.length === 1 ? '' : 's'}</small>
                </div>
              )}
            </div>
            {reviewEligibilityLoading && <p className="review-access-note" role="status">Checking your delivered order…</p>}
            {!user && isReviewLink && (
              <p className="review-access-note" role="status">
                Sign in with the account used for your order to write a review.{' '}
                <Link to={`/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`}>Sign in to continue</Link>
              </p>
            )}
            {user && isReviewLink && !reviewEligibilityLoading && !reviewOrderId && (
              <p className="review-access-note" role={reviewEligibilityError ? 'alert' : 'status'}>
                {reviewEligibilityError
                  ? 'We could not verify this delivered order. Please refresh the page and try again.'
                  : 'A review can be written after this product is delivered on your account.'}
              </p>
            )}
            {reviewOrderId && !hasReviewedSelectedOrder && (
              <form className="review-form" onSubmit={submitReview}>
                <div><p className="eyebrow">Share your experience</p><h3>How did you like this piece?</h3></div>
                <div className="review-rating-control">
                  <fieldset className="review-rating">
                    <legend>Your rating</legend>
                    {Array.from({ length: 5 }, (_, index) => {
                      const value = index + 1
                      return (
                        <button
                          type="button"
                          key={value}
                          className={value <= reviewRating ? 'active' : ''}
                          aria-label={`${value} out of 5 stars`}
                          aria-pressed={reviewRating === value}
                          onClick={() => { setReviewRating(value); setReviewError('') }}
                        >
                          <Star size={21} fill={value <= reviewRating ? 'currentColor' : 'none'} />
                        </button>
                      )
                    })}
                  </fieldset>
                  <span className="review-rating-hint" aria-live="polite">
                    {ratingLabels[reviewRating] || 'Select a star rating to continue'}
                  </span>
                </div>
                <label>Review<textarea required minLength={3} maxLength={1000} value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} placeholder="Tell us about the fit, quality and your experience…" /></label>
                {reviewError && <FeedbackMessage message={reviewError} onDismiss={() => setReviewError('')} />}
                {reviewMessage && <FeedbackMessage message={reviewMessage} onDismiss={() => setReviewMessage('')} variant="success" />}
                <button className="primary-button" type="submit" disabled={reviewSubmitting || reviewRating === 0}>{reviewSubmitting ? 'Submitting…' : 'Submit review'} <ArrowRight size={15} /></button>
              </form>
            )}
            {hasReviewedSelectedOrder && (reviewMessage
              ? <FeedbackMessage message={reviewMessage} onDismiss={() => setReviewMessage('')} variant="success" />
              : submittedReviewFor !== reviewRequestKey
                ? <p className="review-success" role="status">You have already reviewed this product for this order.</p>
                : null
            )}
            {reviews.length > 0 ? (
              <div className="review-list">
                {reviews.map((review) => (
                  <article className="review-card" key={review._id}>
                    <div className="review-card-heading"><strong>{review.user?.name || 'Customer'}</strong><span>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} fill={index < review.rating ? 'currentColor' : 'none'} />)}</span></div>
                    <p>{review.comment}</p>
                    <small>{new Date(review.createdAt).toLocaleDateString()}</small>
                  </article>
                ))}
              </div>
            ) : <p className="review-empty">No reviews yet. Delivered customers can share the first one.</p>}
          </section>
          <section className="product-information" id="product-information">
            <div className="product-information-intro">
              <p className="eyebrow">The details</p>
              <h2>Made to fit your everyday.</h2>
              <p>{product.description}</p>
            </div>
            <div className="product-information-grid">
              <article className="product-information-card">
                <span className="product-information-badge"><Sparkles size={22} /><strong>01</strong></span>
                <div className="product-information-copy">
                  <small>STEP 01 · THE ESSENTIALS</small>
                  <h3>Features</h3>
                  <ul>
                    {(product.features?.length ? product.features : [product.description]).map((feature, index) => <li key={`${feature}-${index}`}>{feature}</li>)}
                  </ul>
                </div>
                <span className="product-information-side-label" aria-hidden="true">FEATURES</span>
              </article>
              <article className="product-information-card">
                <span className="product-information-badge"><Heart size={21} /><strong>02</strong></span>
                <div className="product-information-copy">
                  <small>STEP 02 · MAKE IT YOURS</small>
                  <h3>Ways to style</h3>
                  <ul>
                    {(product.uses?.length ? product.uses : [`A considered addition to your ${product.category.toLowerCase()} collection.`]).map((use, index) => <li key={`${use}-${index}`}>{use}</li>)}
                  </ul>
                </div>
                <span className="product-information-side-label" aria-hidden="true">STYLING</span>
              </article>
              <article className="product-information-card">
                <span className="product-information-badge"><Check size={22} /><strong>03</strong></span>
                <div className="product-information-copy">
                  <small>STEP 03 · KNOW YOUR PIECE</small>
                  <h3>Product information</h3>
                  <dl>
                    <div><dt>Brand</dt><dd>{product.brand}</dd></div>
                    <div><dt>Category</dt><dd>{product.category}</dd></div>
                    {product.material && <div><dt>Material</dt><dd>{product.material}</dd></div>}
                    {product.dimensions && <div><dt>Dimensions</dt><dd>{product.dimensions}</dd></div>}
                    {product.careInstructions && <div><dt>Care</dt><dd>{product.careInstructions}</dd></div>}
                  </dl>
                </div>
                <span className="product-information-side-label" aria-hidden="true">DETAILS</span>
              </article>
              <article className="product-information-card">
                <span className="product-information-badge"><Truck size={22} /><strong>04</strong></span>
                <div className="product-information-copy">
                  <small>STEP 04 · READY WHEN YOU ARE</small>
                  <h3>Availability & care</h3>
                  <ul>
                    <li>{product.stock > 0 ? `${product.stock} ${product.stock === 1 ? 'piece' : 'pieces'} currently available.` : 'This piece is currently out of stock.'}</li>
                    <li>{product.careInstructions || 'Check the product label for care guidance.'}</li>
                    <li>Sign in to track your order after checkout.</li>
                  </ul>
                </div>
                <span className="product-information-side-label" aria-hidden="true">CARE</span>
              </article>
            </div>
          </section>
          </>
        )}
      </main>
    </StoreLayout>
  )
}

export default ProductDetail
