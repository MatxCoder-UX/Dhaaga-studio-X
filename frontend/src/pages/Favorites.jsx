import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Heart, ShoppingBag } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import StoreLayout from '../components/StoreLayout'
import useAuth from '../context/useAuth'
import useWishlist from '../context/useWishlist'
import { apiRequest } from '../lib/api'
import { useSaleClock } from '../lib/sales'

const Favorites = () => {
  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const { savedProductIds } = useWishlist()
  const { user } = useAuth()
  const navigate = useNavigate()
  const saleNow = useSaleClock(products)
  const productsById = useMemo(
    () => new Map(products.map((product) => [product._id, product])),
    [products],
  )
  const favoriteProducts = savedProductIds
    .map((productId) => productsById.get(productId))
    .filter(Boolean)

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

  const handleBuyNow = (product) => {
    const checkoutPath = `/checkout?product=${encodeURIComponent(product.slug)}`
    navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
  }

  return (
    <StoreLayout>
      <main className="wishlist-page">
        <div className="wishlist-heading">
          <div>
            <p className="eyebrow"><Heart size={14} /> Your personal edit</p>
            <h1>Saved favorites</h1>
            <p>Keep the pieces you love close, with their details and current prices all in one place.</p>
          </div>
          <span className="wishlist-total">{savedProductIds.length} {savedProductIds.length === 1 ? 'piece' : 'pieces'} saved</span>
        </div>

        {error && <div className="notice-box" role="alert">{error} Please try again in a moment.</div>}
        {isLoading && <div className="product-grid wishlist-skeletons">{Array.from({ length: 4 }, (_, index) => <div className="product-skeleton" key={index} />)}</div>}
        {!isLoading && !error && favoriteProducts.length > 0 && (
          <div className="product-grid">
            {favoriteProducts.map((product) => (
              <ProductCard key={product._id} product={product} now={saleNow} onBuyNow={handleBuyNow} showDetails />
            ))}
          </div>
        )}
        {!isLoading && !error && favoriteProducts.length === 0 && (
          <div className="empty-state wishlist-empty">
            <span className="wishlist-empty-icon"><Heart size={25} /></span>
            <h2>Your favorite fits will be right here.</h2>
            <p>Tap the heart on any product to save it and find all its details in one place.</p>
            <Link className="primary-button" to="/#shop">Explore the collection <ArrowRight size={16} /></Link>
          </div>
        )}
        {!isLoading && !error && favoriteProducts.length > 0 && (
          <Link className="wishlist-continue" to="/#shop"><ShoppingBag size={15} /> Continue exploring</Link>
        )}
      </main>
    </StoreLayout>
  )
}

export default Favorites
