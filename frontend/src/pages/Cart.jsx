import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import AppLoader from '../components/AppLoader'
import { useCart } from '../context/useCart'
import { apiRequest, formatPrice, resolveMediaUrl } from '../lib/api'
import { getSalePrice, useSaleClock } from '../lib/sales'

const Cart = () => {
  const { items, setQuantity, removeFromCart } = useCart()
  const [inventory, setInventory] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/products', { signal: controller.signal })
      .then(setInventory)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [])

  const currentProducts = useMemo(
    () => new Map(inventory.map((product) => [product._id, product])),
    [inventory],
  )
  const quantitiesByProduct = useMemo(() => items.reduce((totals, item) => {
    totals.set(item.product._id, (totals.get(item.product._id) || 0) + item.quantity)
    return totals
  }, new Map()), [items])
  const saleNow = useSaleClock([...inventory, ...items.map(({ product }) => product)])
  const currentSubtotal = items.reduce((total, { product, quantity }) => (
    total + getSalePrice(currentProducts.get(product._id) || product, saleNow) * quantity
  ), 0)
  const unavailableItems = items.filter(({ product }) => !currentProducts.has(product._id))
  const overStockItems = items.filter(({ product }) => (
    currentProducts.has(product._id)
    && quantitiesByProduct.get(product._id) > currentProducts.get(product._id).stock
  ))
  const colorIssueItems = items.filter(({ product: savedProduct, color }) => {
    const product = currentProducts.get(savedProduct._id)
    if (!product) return false
    const colors = product.colors || []
    if (!colors.length) return Boolean(color?.name)
    return !color?.name || !colors.some((option) => (
      option.name === color.name && option.isAvailable !== false
    ))
  })
  const sizeIssueItems = items.filter(({ product: savedProduct, size }) => {
    const product = currentProducts.get(savedProduct._id)
    if (!product) return false
    const sizes = product.sizes || []
    if (!sizes.length) return Boolean(size)
    return !size || !sizes.some((option) => option.toLowerCase() === size.toLowerCase())
  })
  const canCheckout = !isLoading && !error && items.length > 0
    && unavailableItems.length === 0 && overStockItems.length === 0
    && colorIssueItems.length === 0 && sizeIssueItems.length === 0
  const deliveryFee = currentSubtotal >= 15000 ? 0 : 250

  return (
    <StoreLayout>
      {isLoading && <AppLoader label="Checking your cart" />}
      <main className="cart-page">
        <p className="eyebrow">Your selection</p>
        <h1>Your shopping cart</h1>
        <p className="cart-intro">Review your selected styles and quantities before checkout.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!isLoading && items.length === 0 && (
          <div className="empty-state cart-empty">
            <ShoppingBag size={26} />
            <h2>Your cart is waiting for something lovely.</h2>
            <p>Explore the collection and add a piece you love.</p>
            <Link className="primary-button" to="/#shop">Continue shopping</Link>
          </div>
        )}
        {items.length > 0 && (
          <div className="cart-layout">
            <section className="cart-items" aria-label="Items in your cart" data-agent-scroll="cart-items">
              {items.map(({ product: savedProduct, quantity, color, size }) => {
                const product = currentProducts.get(savedProduct._id)
                const displayProduct = product || savedProduct
                const availableStock = product?.stock ?? 0
                const unavailable = !isLoading && !product
                const totalProductQuantity = quantitiesByProduct.get(savedProduct._id) || quantity
                const shortOnStock = Boolean(product) && totalProductQuantity > availableStock
                const otherVariantQuantity = items
                  .filter((item) => item.product._id === savedProduct._id && (
                    (item.color?.name || '') !== (color?.name || '') || (item.size || '') !== (size || '')
                  ))
                  .reduce((total, item) => total + item.quantity, 0)
                const lineStockLimit = Math.max(0, availableStock - otherVariantQuantity)
                const colors = product?.colors || []
                const selectedColorAvailable = color?.name
                  ? colors.some((option) => option.name === color.name && option.isAvailable !== false)
                  : colors.length === 0
                const colorNeedsSelection = Boolean(product && (!selectedColorAvailable || (colors.length > 0 && !color?.name)))
                const colorIssueMessage = color?.name && colors.length === 0
                  ? 'This product no longer offers the saved color. Remove this item or contact the store.'
                  : colors.length > 0 && color?.name
                    ? 'This color is unavailable. Choose another color to continue.'
                    : 'Choose a color on the product page before checkout.'
                const sizes = product?.sizes || []
                const selectedSizeAvailable = size
                  ? sizes.some((option) => option.toLowerCase() === size.toLowerCase())
                  : sizes.length === 0
                const sizeNeedsSelection = Boolean(product && (!selectedSizeAvailable || (sizes.length > 0 && !size)))
                const sizeIssueMessage = size && sizes.length === 0
                  ? 'This product no longer offers the saved size. Remove it or contact the store.'
                  : 'Choose a size on the product page before checkout.'
                const currentPrice = getSalePrice(displayProduct, saleNow)
                return (
                  <article className="cart-item" key={`${savedProduct._id}:${color?.name || ''}:${size || ''}`}>
                    <Link to={`/products/${displayProduct.slug}`} className="cart-item-image">
                      <img src={resolveMediaUrl(displayProduct.imageUrl)} alt={displayProduct.name} />
                    </Link>
                    <div className="cart-item-info">
                      <span className="eyebrow">{displayProduct.category}</span>
                      <Link className="cart-item-name" to={`/products/${displayProduct.slug}`}>{displayProduct.name}</Link>
                      <span className="cart-item-brand">{displayProduct.brand}</span>
                      {color?.name && <span className="cart-item-color"><i style={{ backgroundColor: color.hex }} aria-hidden="true" /> Color: {color.name}</span>}
                      {size && <span className="cart-item-size">Size: {size}</span>}
                      {colorNeedsSelection && (
                        <p className="cart-stock-error">
                          {colorIssueMessage}{' '}
                          {(colors.length > 0 || !color?.name) && <Link to={`/products/${displayProduct.slug}`}>Choose color</Link>}
                        </p>
                      )}
                      {sizeNeedsSelection && (
                        <p className="cart-stock-error">
                          {sizeIssueMessage}{' '}
                          {(sizes.length > 0 || !size) && <Link to={`/products/${displayProduct.slug}`}>Choose size</Link>}
                        </p>
                      )}
                      {unavailable && <p className="cart-stock-error">This product is no longer available. Remove it to continue.</p>}
                      {shortOnStock && <p className="cart-stock-error">Only {availableStock} item{availableStock === 1 ? '' : 's'} available across all options. Reduce the quantity to continue.</p>}
                      {product && !shortOnStock && availableStock <= 5 && (
                        <p className="cart-stock-note">{availableStock === 0 ? 'Currently out of stock' : `Only ${availableStock} left in stock`}</p>
                      )}
                      <div className="cart-item-controls">
                        <div className="quantity-control">
                          <button type="button" aria-label={`Decrease ${savedProduct.name} quantity`} disabled={quantity <= 1} onClick={() => setQuantity(savedProduct._id, color?.name || '', size || '', quantity - 1, availableStock)}><Minus size={14} /></button>
                          <span>{quantity}</span>
                          <button type="button" aria-label={`Increase ${savedProduct.name} quantity`} disabled={!product || quantity >= Math.min(lineStockLimit, 20)} onClick={() => setQuantity(savedProduct._id, color?.name || '', size || '', quantity + 1, availableStock)}><Plus size={14} /></button>
                        </div>
                        <button className="cart-remove" type="button" onClick={() => removeFromCart(savedProduct._id, color?.name || '', size || '')}><Trash2 size={14} /> Remove</button>
                      </div>
                    </div>
                    <strong className="cart-item-price">{formatPrice(currentPrice * quantity)}</strong>
                  </article>
                )
              })}
            </section>
            <aside className="cart-summary">
              <h2>Order summary</h2>
              <div className="summary-line"><span>Subtotal</span><strong>{formatPrice(currentSubtotal)}</strong></div>
              <div className="summary-line"><span>Delivery</span><strong>{deliveryFee === 0 ? 'Complimentary' : formatPrice(deliveryFee)}</strong></div>
              <div className="summary-line summary-total"><span>Total</span><strong>{formatPrice(currentSubtotal + deliveryFee)}</strong></div>
              {(unavailableItems.length > 0 || overStockItems.length > 0) && <p className="cart-stock-error">Remove unavailable products or adjust quantities to match current stock.</p>}
              {canCheckout
                ? <Link className="primary-button cart-checkout" to="/checkout?cart=1">Continue to checkout <ArrowRight size={17} /></Link>
                : <button className="primary-button cart-checkout" type="button" disabled>Continue to checkout <ArrowRight size={17} /></button>}
              <Link className="cart-continue" to="/#shop">Continue shopping</Link>
              <p className="secure-caption">Cash on delivery · Free delivery over Rs 15,000</p>
            </aside>
          </div>
        )}
      </main>
    </StoreLayout>
  )
}

export default Cart
