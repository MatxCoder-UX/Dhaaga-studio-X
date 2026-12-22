import { useState } from 'react'
import { ArrowUpRight, Clock3, Heart, HeartOff, PackageX, ShoppingBag, Star } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/useCart'
import useWishlist from '../context/useWishlist'
import { formatPrice, resolveMediaUrl } from '../lib/api'
import { formatSaleCountdown, getSalePrice, getSaleTimeRemaining, isSaleActive, isSaleScheduled } from '../lib/sales'
import BrandLogo from './BrandLogo'
import FeedbackMessage from './FeedbackMessage'

const ProductCard = ({
  product,
  onBuyNow,
  now,
  showDetails = false,
  showSalesCount = false,
  animationIndex = 0,
}) => {
  const navigate = useNavigate()
  const { addToCart } = useCart()
  const { isFavorite, toggleFavorite, removeFavorite } = useWishlist()
  const [cartMessage, setCartMessage] = useState('')
  const [favoriteError, setFavoriteError] = useState('')
  const isSaved = isFavorite(product._id)
  const activeSale = isSaleActive(product, now)
  const scheduledSale = isSaleScheduled(product, now)
  const price = getSalePrice(product, now)
  const compareAtPrice = activeSale ? product.price : product.compareAtPrice
  const hasOptions = Boolean(product.colors?.length || product.sizes?.length)
  const discount = compareAtPrice > price
    ? Math.round((1 - price / compareAtPrice) * 100)
    : 0
  const cardClasses = [
    'product-card',
    !showDetails && 'product-card-collection',
  ].filter(Boolean).join(' ')

  return (
    <article
      className={cardClasses}
      style={{ '--card-index': animationIndex }}
    >
      <div className="product-image-link">
        <div className="product-image-wrap">
          {discount > 0 && <span className={activeSale ? 'discount-badge hot-sale-badge' : 'discount-badge'}>{activeSale ? `HOT SALE · ${discount}%` : `-${discount}%`}</span>}
          {scheduledSale && <span className="discount-badge scheduled-sale-badge">SALE SOON · {product.saleDiscountPercent}%</span>}
          {product.stock < 1 && <span className="out-of-stock-image-label">Out of stock</span>}
          {product.stock < 1 && <span className="out-of-stock-cross" aria-hidden="true"><i /><i /></span>}
          <Link className="product-image-action" to={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
            <img
              src={resolveMediaUrl(product.imageUrl)}
              alt={product.name}
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden'
                event.currentTarget.parentElement.parentElement.classList.add('image-unavailable')
              }}
            />
            <span className="image-fallback" aria-hidden="true"><BrandLogo className="product-fallback-logo" /></span>
          </Link>
          <button
            className={isSaved ? 'favorite-button saved' : 'favorite-button'}
            type="button"
            aria-label={isSaved ? `Remove ${product.name} from saved items` : `Save ${product.name}`}
            aria-pressed={isSaved}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              const updated = toggleFavorite(product._id)
              setFavoriteError(updated ? '' : 'Favorites could not be updated in this browser.')
            }}
          >
            <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
      <div className={showDetails ? 'product-card-info wishlist-card-info' : 'product-card-info'}>
        {showDetails && <div className="product-meta"><span>{product.category}</span><span className="rating"><Star size={13} fill="currentColor" /> {product.rating?.toFixed(1) || '4.8'}</span></div>}
        <Link className="product-name" to={`/products/${product.slug}`}>{product.name}</Link>
        {product.isDemoProduct && <span className="product-demo-label">Demo listing · details and stock are examples</span>}
        {showSalesCount && <span className="product-sales-count">{Number(product.unitsSold || 0).toLocaleString()} sold</span>}
        {showDetails && product.brand && <span className="product-card-brand">{product.brand}</span>}
        {showDetails && <p className="product-card-description">{product.description}</p>}
        {showDetails && (
          <Link className="product-view-details" to={`/products/${product.slug}`}>
            View details <ArrowUpRight size={14} />
          </Link>
        )}
        {showDetails && (
          <div className="wishlist-product-details">
            <p>{product.description}</p>
            <dl>
              {[
                ['Brand', product.brand],
                ['Material', product.material],
                ['Dimensions', product.dimensions],
                ['Care', product.careInstructions],
                ['Availability', product.stock > 0 ? `${product.stock} in stock` : 'Currently out of stock'],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <button
              className="wishlist-remove-button"
              type="button"
              onClick={() => setFavoriteError(removeFavorite(product._id) ? '' : 'This favorite could not be removed.')}
            >
              <HeartOff size={14} /> Remove from favorites
            </button>
          </div>
        )}
        <div className="product-price-row">
          <strong>{formatPrice(price)}</strong>
          {compareAtPrice > price && <del>{formatPrice(compareAtPrice)}</del>}
        </div>
        {showDetails && activeSale && <span className="product-sale-timer"><Clock3 size={12} /> Ends in {formatSaleCountdown(getSaleTimeRemaining(product.saleEndsAt, now))}</span>}
        {showDetails && scheduledSale && <span className="product-sale-timer sale-upcoming-timer"><Clock3 size={12} /> Starts in {formatSaleCountdown(getSaleTimeRemaining(product.saleStartsAt, now))}</span>}
        {favoriteError && <FeedbackMessage message={favoriteError} onDismiss={() => setFavoriteError('')} className="favorite-inline-error" />}
        {cartMessage && <FeedbackMessage message={cartMessage} onDismiss={() => setCartMessage('')} variant="success" className="cart-inline-message" />}
        {!showDetails && (
          <div className="product-card-purchase-actions">
            <button
              className="product-card-add-button"
              type="button"
              disabled={product.stock < 1}
              onClick={() => {
                if (hasOptions) {
                  navigate(`/products/${product.slug}`)
                  return
                }
                setCartMessage(addToCart(product).message)
              }}
            >
              {product.stock < 1 ? <PackageX size={15} /> : <ShoppingBag size={15} />}
              {product.stock < 1 ? 'Sold out' : 'Add to cart'}
            </button>
            <button
              className="buy-button"
              type="button"
              disabled={product.stock < 1}
              onClick={() => {
                if (hasOptions) {
                  navigate(`/products/${product.slug}`)
                  return
                }
                onBuyNow(product)
              }}
            >
              {product.stock < 1 ? 'Sold out' : 'Buy now'}
              {product.stock > 0 && <ArrowUpRight size={16} />}
            </button>
          </div>
        )}
        {showDetails && (
          <button
            className="buy-button"
            type="button"
            disabled={product.stock < 1}
            onClick={() => {
              if (hasOptions) {
                navigate(`/products/${product.slug}`)
                return
              }
              onBuyNow(product)
            }}
          >
            {product.stock < 1 ? 'Sold out' : 'Buy now'}
            {product.stock > 0 && <ArrowUpRight size={16} />}
          </button>
        )}
      </div>
    </article>
  )
}

export default ProductCard
