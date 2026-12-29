import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, Copy, CreditCard, LockKeyhole, Smartphone, Truck, WalletCards } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import AppLoader from '../components/AppLoader'
import FeedbackMessage from '../components/FeedbackMessage'
import useAuth from '../context/useAuth'
import { useCart } from '../context/useCart'
import { apiRequest, formatPrice, getPublicContactSettings, resolveMediaUrl } from '../lib/api'
import { getSalePrice, useSaleClock } from '../lib/sales'

const EMPTY_PRODUCTS = []
const makeCheckoutLine = (product, quantity, requestedColor, requestedSize = '') => {
  const requestedName = requestedColor?.name || ''
  const options = product.colors || []
  const selectedOption = requestedName
    ? options.find((option) => option.name.toLowerCase() === requestedName.toLowerCase())
    : null
  const colorInvalid = options.length
    ? !selectedOption || selectedOption.isAvailable === false
    : Boolean(requestedName)
  const sizes = product.sizes || []
  const size = sizes.find((option) => option.toLowerCase() === requestedSize.toLowerCase()) || ''
  const sizeInvalid = sizes.length
    ? !size
    : Boolean(requestedSize)
  return {
    product,
    quantity,
    color: selectedOption
      ? { name: selectedOption.name, hex: selectedOption.hex }
      : requestedName ? { name: requestedName } : null,
    colorInvalid,
    size: size || requestedSize,
    sizeInvalid,
  }
}

const Checkout = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { items: cartItems, clearCart } = useCart()
  const slug = searchParams.get('product')
  const requestedColorName = searchParams.get('color') || ''
  const requestedSizeName = searchParams.get('size') || ''
  const cartMode = searchParams.get('cart') === '1'
  const preselectedCoupon = searchParams.get('coupon') || ''
  const quantity = Math.min(20, Math.max(1, Number(searchParams.get('quantity')) || 1))
  const cartKey = cartItems.map(({ product, quantity: itemQuantity, color, size }) => `${product._id}:${color?.name || ''}:${size || ''}:${itemQuantity}`).join('|')
  const requestKey = cartMode ? `cart:${cartKey}` : slug || ''
  const [result, setResult] = useState({ key: '', products: [], error: '' })
  const [form, setForm] = useState({ fullName: user.name, phone: '', address: '', city: '', postalCode: '' })
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [couponCode, setCouponCode] = useState(preselectedCoupon)
  const [appliedCoupon, setAppliedCoupon] = useState(null)
  const [couponMessage, setCouponMessage] = useState('')
  const [couponError, setCouponError] = useState('')
  const [couponApplying, setCouponApplying] = useState(false)
  const [availableCoupons, setAvailableCoupons] = useState([])
  const [paymentSettings, setPaymentSettings] = useState(null)
  const [paymentSettingsError, setPaymentSettingsError] = useState('')
  const [safepayConfig, setSafepayConfig] = useState({ enabled: false, environment: 'sandbox', currency: 'PKR' })
  const [safepayConfigError, setSafepayConfigError] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash_on_delivery')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentSlipUrl, setPaymentSlipUrl] = useState('')
  const [paymentSlipName, setPaymentSlipName] = useState('')
  const [paymentSlipError, setPaymentSlipError] = useState('')
  const [copiedAccount, setCopiedAccount] = useState('')
  const autoCouponAttempted = useRef(false)
  const isLoading = Boolean(requestKey) && (cartMode ? cartItems.length > 0 : true) && result.key !== requestKey
  const inventoryLoaded = !isLoading && result.key === requestKey && !result.error

  useEffect(() => {
    const handleAssistantFill = (event) => {
      const limits = { fullName: 100, phone: 30, address: 300, city: 80, postalCode: 20 }
      const source = event.detail?.fields
      const fields = source && typeof source === 'object'
        ? Object.fromEntries(Object.entries(limits).flatMap(([key, maxLength]) => {
          const value = typeof source[key] === 'string' ? source[key].trim().slice(0, maxLength) : ''
          return value ? [[key, value]] : []
        }))
        : {}
      const appliedFields = Object.keys(fields)
      if (appliedFields.length) setForm((current) => ({ ...current, ...fields }))
      const resultingForm = { ...form, ...fields }
      window.requestAnimationFrame(() => {
        const inputs = document.querySelectorAll('#checkout-shipping input')
        const actualState = {
          fullName: inputs[0]?.value || resultingForm.fullName,
          phone: inputs[1]?.value || resultingForm.phone,
          address: document.querySelector('[autocomplete="street-address"]')?.value || resultingForm.address,
          city: document.querySelector('[autocomplete="address-level2"]')?.value || resultingForm.city,
          postalCode: document.querySelector('[autocomplete="postal-code"]')?.value || resultingForm.postalCode,
        }
        event.detail?.respond?.({
          applied: appliedFields.length > 0,
          fields: appliedFields,
          resultingState: actualState,
        })
      })
    }
    window.addEventListener('alpha-matx-fill-checkout', handleAssistantFill)
    return () => {
      window.removeEventListener('alpha-matx-fill-checkout', handleAssistantFill)
    }
  }, [form])

  useEffect(() => {
    const controller = new AbortController()
    if (cartMode) {
      if (!cartItems.length) return () => controller.abort()
      apiRequest('/products', { signal: controller.signal })
        .then((products) => setResult({ key: requestKey, products, error: '' }))
        .catch((requestError) => {
          if (requestError.name !== 'AbortError') setResult({ key: requestKey, products: [], error: requestError.message })
        })
      return () => controller.abort()
    }

    if (!slug) return () => controller.abort()

    apiRequest(`/products/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then((product) => setResult({ key: requestKey, products: [product], error: '' }))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setResult({ key: requestKey, products: [], error: requestError.message })
      })
    return () => controller.abort()
  }, [cartMode, cartItems, requestKey, slug])

  const products = result.key === requestKey ? result.products : EMPTY_PRODUCTS
  const saleNow = useSaleClock([...products, ...cartItems.map(({ product }) => product)])
  const lines = useMemo(() => {
    if (cartMode) {
      return cartItems.map(({ product: savedProduct, quantity: itemQuantity, color, size }) => {
        const product = products.find((item) => item._id === savedProduct._id) || savedProduct
        return {
          ...makeCheckoutLine(product, itemQuantity, color, size || ''),
          unavailable: inventoryLoaded && !products.some((item) => item._id === savedProduct._id),
        }
      })
    }
    return products.length
      ? [{ ...makeCheckoutLine(products[0], quantity, { name: requestedColorName }, requestedSizeName), unavailable: false }]
      : []
  }, [cartMode, cartItems, inventoryLoaded, products, quantity, requestedColorName, requestedSizeName])

  const subtotal = lines.reduce((total, item) => total + getSalePrice(item.product, saleNow) * item.quantity, 0)
  const eligibleSubtotal = appliedCoupon?.productIds?.length
    ? lines
      .filter(({ product }) => appliedCoupon.productIds.includes(product._id))
      .reduce((total, item) => total + getSalePrice(item.product, saleNow) * item.quantity, 0)
    : subtotal
  const couponDiscount = appliedCoupon
    ? Math.round((eligibleSubtotal * appliedCoupon.discountPercent / 100 + Number.EPSILON) * 100) / 100
    : 0
  const deliveryFee = subtotal >= 15000 ? 0 : 250
  const orderTotal = Math.max(0, subtotal - couponDiscount) + deliveryFee
  const unavailableLine = lines.find(({ unavailable }) => unavailable)
  const requestedQuantities = lines.reduce((totals, line) => {
    totals.set(line.product._id, (totals.get(line.product._id) || 0) + line.quantity)
    return totals
  }, new Map())
  const shortOnStockLine = lines.find(({ product }) => (
    !product.stock || product.stock < requestedQuantities.get(product._id)
  ))
  const invalidColorLine = lines.find(({ colorInvalid }) => colorInvalid)
  const invalidSizeLine = lines.find(({ sizeInvalid }) => sizeInvalid)
  const canPlaceOrder = lines.length > 0
    && !unavailableLine
    && !shortOnStockLine
    && !invalidColorLine
    && !invalidSizeLine
    && !result.error
    && !isLoading
    && (!['easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer'].includes(paymentMethod) || Boolean(paymentSlipUrl))
  useEffect(() => {
    const handleAssistantReview = (event) => {
      const resultingState = {
        shippingAddress: form,
        items: lines.map(({ product, quantity: itemQuantity, size, color }) => ({
          name: product.name,
          quantity: itemQuantity,
          size: size || '',
          color: color?.name || '',
          unitPrice: getSalePrice(product, saleNow),
        })),
        subtotal,
        deliveryFee,
        total: orderTotal,
        canPlaceOrder,
        orderSubmitted: false,
      }
      event.detail?.respond?.({ success: true, resultingState })
    }
    window.addEventListener('alpha-matx-review-checkout', handleAssistantReview)
    return () => window.removeEventListener('alpha-matx-review-checkout', handleAssistantReview)
  }, [canPlaceOrder, deliveryFee, form, lines, orderTotal, saleNow, subtotal])
  const resultError = result.key === requestKey ? result.error : ''
  const applicableCoupons = availableCoupons.filter((coupon) => (
    !coupon.productIds?.length || lines.some(({ product }) => coupon.productIds.includes(product._id))
  ))
  const paymentOptions = [
    { value: 'cash_on_delivery', label: 'Cash on delivery', detail: 'Pay when the parcel arrives.' },
    {
      value: 'safepay',
      label: 'Credit / debit card · Safepay',
      detail: safepayConfig.enabled
        ? `Secure card checkout · ${safepayConfig.currency}`
        : 'Card checkout is not configured yet.',
      enabled: safepayConfig.enabled,
    },
    {
      value: 'easypaisa_transfer',
      label: 'Easypaisa transfer',
      detail: paymentSettings?.easypaisaAccountNumber
        ? `${paymentSettings.easypaisaAccountName} · ${paymentSettings.easypaisaAccountNumber}`
        : 'Not configured by the store yet.',
      enabled: Boolean(paymentSettings?.easypaisaAccountNumber),
    },
    {
      value: 'jazzcash_transfer',
      label: 'JazzCash transfer',
      detail: paymentSettings?.jazzcashAccountNumber
        ? `${paymentSettings.jazzcashAccountName} · ${paymentSettings.jazzcashAccountNumber}`
        : 'Not configured by the store yet.',
      enabled: Boolean(paymentSettings?.jazzcashAccountNumber),
    },
    {
      value: 'bank_transfer',
      label: 'Bank transfer',
      detail: paymentSettings?.bankAccountNumber
        ? `${paymentSettings.bankName} · ${paymentSettings.bankAccountName} · ${paymentSettings.bankAccountNumber}${paymentSettings.bankIban ? ` · IBAN ${paymentSettings.bankIban}` : ''}`
        : 'Not configured by the store yet.',
      enabled: Boolean(paymentSettings?.bankAccountNumber),
    },
  ]
  const selectedPaymentOption = paymentOptions.find((option) => option.value === paymentMethod)
  const choosePaymentMethod = (option) => {
    if (option.enabled === false) return
    setPaymentMethod(option.value)
    setPaymentReference('')
    if (option.value !== 'easypaisa_transfer' && option.value !== 'jazzcash_transfer' && option.value !== 'bank_transfer') {
      setPaymentSlipUrl('')
      setPaymentSlipName('')
      setPaymentSlipError('')
    }
  }

  const choosePaymentSlip = (event) => {
    const file = event.target.files?.[0]
    setPaymentSlipError('')
    if (!file) {
      setPaymentSlipUrl('')
      setPaymentSlipName('')
      return
    }
    if (!/^image\/(?:jpeg|png|webp)$/i.test(file.type)) {
      setPaymentSlipError('Choose a JPG, PNG, or WebP payment slip.')
      event.target.value = ''
      return
    }
    if (file.size > 600 * 1024) {
      setPaymentSlipError('Payment slip must be smaller than 600 KB.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setPaymentSlipUrl(typeof reader.result === 'string' ? reader.result : '')
      setPaymentSlipName(file.name)
    }
    reader.onerror = () => setPaymentSlipError('The payment slip could not be read.')
    reader.readAsDataURL(file)
  }

  const copyPaymentDetail = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedAccount(label)
      window.setTimeout(() => setCopiedAccount(''), 1800)
    } catch {
      setSubmitError(`Copy the ${label} manually: ${value}`)
    }
  }

  useEffect(() => {
    let active = true
    apiRequest('/coupons/active')
      .then((coupons) => {
        if (active) setAvailableCoupons(coupons)
      })
      .catch((requestError) => {
        if (active) setCouponError(requestError.message)
      })
    getPublicContactSettings()
      .then(({ settings }) => {
        if (active) setPaymentSettings(settings)
      })
      .catch((requestError) => {
        if (active) setPaymentSettingsError(requestError.message)
      })
    apiRequest('/payments/safepay/config')
      .then((config) => {
        if (active) setSafepayConfig(config)
      })
      .catch((requestError) => {
        if (active) setSafepayConfigError(requestError.message)
      })
    return () => { active = false }
  }, [])

  const submitOrder = async (event) => {
    event.preventDefault()
    setSubmitError('')
    setIsSubmitting(true)
    try {
      const data = await apiRequest('/orders', {
        method: 'POST',
        auth: true,
        body: {
          items: lines.map(({ product, quantity: itemQuantity, color, size }) => ({
            productId: product._id,
            quantity: itemQuantity,
            color: color?.name || null,
            size: size || null,
          })),
          couponCode: appliedCoupon?.code || '',
          shippingAddress: form,
          paymentMethod,
          paymentReference: ['easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer'].includes(paymentMethod)
            ? paymentReference.trim()
            : '',
          paymentSlipUrl: ['easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer'].includes(paymentMethod)
            ? paymentSlipUrl
            : '',
        },
      })
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl)
        return
      }
      if (cartMode) clearCart()
      navigate(`/order-confirmation/${data.order.orderNumber}`, {
        replace: true,
        state: { order: data.order, emailNotifications: data.emailNotifications },
      })
    } catch (requestError) {
      setSubmitError(requestError.message)
      if (cartMode) {
        apiRequest('/products')
          .then((freshProducts) => setResult({ key: requestKey, products: freshProducts, error: '' }))
          .catch((refreshError) => setSubmitError(`${requestError.message} Inventory refresh failed: ${refreshError.message}`))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const applyCoupon = useCallback(async (requestedCode = couponCode) => {
    const code = requestedCode.trim()
    if (!code) {
      setCouponMessage('')
      setCouponError('Enter a coupon code before applying.')
      return
    }
    setCouponApplying(true)
    setCouponError('')
    setCouponMessage('')
    setAppliedCoupon(null)
    try {
      const data = await apiRequest('/coupons/validate', {
        method: 'POST',
        body: { code, productIds: lines.map(({ product }) => product._id) },
      })
      setAppliedCoupon(data.coupon)
      setCouponCode(data.coupon.code)
      setCouponMessage(data.message)
    } catch (requestError) {
      setCouponError(requestError.message)
    } finally {
      setCouponApplying(false)
    }
  }, [couponCode, lines])

  useEffect(() => {
    if (!preselectedCoupon || !canPlaceOrder || autoCouponAttempted.current) return
    autoCouponAttempted.current = true
    setCouponCode(preselectedCoupon)
    applyCoupon(preselectedCoupon)
  }, [applyCoupon, canPlaceOrder, preselectedCoupon])

  return (
    <StoreLayout>
      {isSubmitting && <AppLoader label="Placing your order" />}
      <main className="checkout-page">
        <Link className="back-link" to={cartMode ? '/cart' : `/products/${slug || ''}`}><ArrowLeft size={15} /> {cartMode ? 'Back to cart' : 'Back to product'}</Link>
        <div className="checkout-heading"><p className="eyebrow">Almost yours</p><h1>Delivery details</h1><p>We&apos;ll get your new everyday favorites to you with care.</p></div>
        {!isLoading && !cartMode && !slug && <p className="form-error" role="alert">Choose a product before checkout.</p>}
        {!isLoading && cartMode && cartItems.length === 0 && (
          <div className="empty-state"><h2>Your cart is empty.</h2><p>Add some pieces before checking out.</p><Link className="primary-button" to="/#shop">Explore the collection</Link></div>
        )}
        {isLoading && <div className="form-loading">Checking product availability…</div>}
        {submitError && <FeedbackMessage message={submitError} onDismiss={() => setSubmitError('')} />}
        {resultError && !isLoading && <p className="form-error" role="alert">{resultError}</p>}
        {!isLoading && lines.length > 0 && (
          <div className="checkout-layout">
            <form className="checkout-form" onSubmit={submitOrder}>
              <h2>Where should we deliver?</h2>
              <div className="delivery-details-grid">
                <section className="delivery-form-section" id="checkout-shipping">
                  <header><span>01</span><div><strong>Contact information</strong><small>Who should receive this parcel?</small></div></header>
                  <div className="form-stack delivery-fields">
                    <label>Full name<input required autoComplete="name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
                    <label>Phone number<input required autoComplete="tel" type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
                  </div>
                </section>
                <section className="delivery-form-section">
                  <header><span>02</span><div><strong>Delivery address</strong><small>Add the complete destination details.</small></div></header>
                  <div className="form-stack delivery-fields">
                    <label className="delivery-address-field">Street address<input required autoComplete="street-address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
                    <label>City<input required autoComplete="address-level2" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
                    <label>Postal code<input required autoComplete="postal-code" maxLength={20} value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} /></label>
                  </div>
                </section>
              </div>
              <fieldset className="payment-methods">
                <legend>Choose payment method</legend>
                {paymentOptions.map((option) => (
                  <label
                    className={[
                      'payment-method',
                      paymentMethod === option.value && 'selected',
                      option.enabled === false && 'payment-method-unavailable',
                    ].filter(Boolean).join(' ')}
                    key={option.value}
                    aria-disabled={option.enabled === false || undefined}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.value}
                      checked={paymentMethod === option.value}
                      disabled={option.enabled === false}
                      onChange={() => choosePaymentMethod(option)}
                    />
                    <span className="payment-method-icon">
                      {option.value === 'cash_on_delivery'
                        ? <Truck size={20} />
                        : option.value === 'safepay'
                          ? <CreditCard size={20} />
                        : option.value === 'easypaisa_transfer'
                          ? <Smartphone size={20} />
                          : option.value === 'jazzcash_transfer'
                            ? <WalletCards size={20} />
                            : <Building2 size={20} />}
                    </span>
                    <span><strong>{option.label}</strong><small>{option.detail}</small></span>
                    <span className="payment-method-check" aria-hidden="true">{paymentMethod === option.value ? '✓' : ''}</span>
                  </label>
                ))}
              </fieldset>
              {paymentSettingsError && <p className="form-error" role="alert">Payment instructions could not be loaded: {paymentSettingsError}</p>}
              {safepayConfigError && <p className="form-error" role="alert">Card payment availability could not be checked: {safepayConfigError}</p>}
              {['easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer'].includes(paymentMethod) && selectedPaymentOption?.enabled && (
                <div className="payment-instructions">
                  <p className="payment-instructions-eyebrow">Send the payment to</p>
                  {paymentMethod === 'easypaisa_transfer' && (
                    <div className="recipient-details">
                      <div><span>Account name</span><strong>{paymentSettings.easypaisaAccountName}</strong></div>
                      <div><span>Easypaisa number</span><button type="button" onClick={() => copyPaymentDetail('Easypaisa number', paymentSettings.easypaisaAccountNumber)}>{copiedAccount === 'Easypaisa number' ? 'Copied' : paymentSettings.easypaisaAccountNumber} <Copy size={13} /></button></div>
                    </div>
                  )}
                  {paymentMethod === 'jazzcash_transfer' && (
                    <div className="recipient-details">
                      <div><span>Account name</span><strong>{paymentSettings.jazzcashAccountName}</strong></div>
                      <div><span>JazzCash number</span><button type="button" onClick={() => copyPaymentDetail('JazzCash number', paymentSettings.jazzcashAccountNumber)}>{copiedAccount === 'JazzCash number' ? 'Copied' : paymentSettings.jazzcashAccountNumber} <Copy size={13} /></button></div>
                    </div>
                  )}
                  {paymentMethod === 'bank_transfer' && (
                    <div className="recipient-details">
                      <div><span>Bank</span><strong>{paymentSettings.bankName}</strong></div>
                      <div><span>Account name</span><strong>{paymentSettings.bankAccountName}</strong></div>
                      <div><span>Account number</span><button type="button" onClick={() => copyPaymentDetail('Account number', paymentSettings.bankAccountNumber)}>{copiedAccount === 'Account number' ? 'Copied' : paymentSettings.bankAccountNumber} <Copy size={13} /></button></div>
                      {paymentSettings.bankIban && <div><span>IBAN</span><button type="button" onClick={() => copyPaymentDetail('IBAN', paymentSettings.bankIban)}>{copiedAccount === 'IBAN' ? 'Copied' : paymentSettings.bankIban} <Copy size={13} /></button></div>}
                    </div>
                  )}
                  <label>Transaction reference
                    <input required maxLength={80} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Example: 20261121-ABC123" />
                  </label>
                  <label>Payment slip
                    <input required type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePaymentSlip} />
                  </label>
                  {paymentSlipName && <small>Selected: {paymentSlipName}</small>}
                  {paymentSlipError && <p className="form-error" role="alert">{paymentSlipError}</p>}
                  <small>After placing the order, it will be marked pending until the store confirms the payment.</small>
                </div>
              )}
              {paymentMethod === 'cash_on_delivery' && <div className="payment-note"><Truck size={18} /><span><strong>Cash on delivery</strong><small>Pay when your order arrives.</small></span></div>}
              {paymentMethod === 'safepay' && selectedPaymentOption?.enabled && <div className="payment-note"><CreditCard size={18} /><span><strong>Secure card checkout</strong><small>You&apos;ll continue to Safepay&apos;s secure page. The customer&apos;s card details are handled by Safepay.</small></span></div>}
              {unavailableLine && <p className="form-error">“{unavailableLine.product.name}” is no longer available. Return to your cart and remove it.</p>}
              {shortOnStockLine && !unavailableLine && <p className="form-error">Only {shortOnStockLine.product.stock} of “{shortOnStockLine.product.name}” are currently available. Update your cart quantity.</p>}
              {invalidColorLine && <p className="form-error">Choose an available color for “{invalidColorLine.product.name}” before placing your order.</p>}
              {invalidSizeLine && <p className="form-error">Choose an available size for “{invalidSizeLine.product.name}” before placing your order.</p>}
              <button className="primary-button form-submit" type="submit" disabled={!canPlaceOrder || selectedPaymentOption?.enabled === false || isSubmitting || couponApplying}>
                Place order · {formatPrice(orderTotal)} <ArrowRight size={17} />
              </button>
              <p className="secure-caption"><LockKeyhole size={14} /> Your order will be saved to your account.</p>
            </form>
            <aside className="order-summary">
              <h2>{cartMode ? 'Your pieces' : 'Your piece'}</h2>
              <div className="checkout-items">
                {lines.map(({ product, quantity: itemQuantity, color, colorInvalid, size, sizeInvalid }) => (
                  <div className="summary-product" key={`${product._id}:${color?.name || ''}:${size || ''}`}>
                    <img src={resolveMediaUrl(product.imageUrl)} alt={product.name} />
                    <div>
                      <strong>{product.name}</strong>
                      {color?.name && <span className="checkout-item-color"><i style={{ backgroundColor: color.hex }} aria-hidden="true" />Color: {color.name}</span>}
                      {colorInvalid && !color?.name && <span className="checkout-item-color missing">Choose a color</span>}
                      {size && <span className="checkout-item-color">Size: {size}</span>}
                      {sizeInvalid && !size && <span className="checkout-item-color missing">Choose a size</span>}
                      <span>Qty {itemQuantity}</span>
                    </div>
                    <strong>{formatPrice(getSalePrice(product, saleNow) * itemQuantity)}</strong>
                  </div>
                ))}
              </div>
              <div className="coupon-entry">
                {applicableCoupons.length > 0 && (
                  <div className="checkout-coupon-marquee" aria-label="Available coupon offer">
                    <div className="coupon-marquee-track">
                      {applicableCoupons.slice(0, 3).map((coupon) =>
                        Array.from({ length: 2 }, (_, index) => (
                          <span key={`${coupon.code}-${index}`}>Special offer · {coupon.discountPercent}% off · Code {coupon.code} · </span>
                        )),
                      )}
                    </div>
                  </div>
                )}
                <label htmlFor="checkout-coupon">Coupon code</label>
                <div className="coupon-entry-controls">
                  <input
                    id="checkout-coupon"
                    autoComplete="off"
                    maxLength={24}
                    value={couponCode}
                    onChange={(event) => {
                      setCouponCode(event.target.value.toUpperCase())
                      setAppliedCoupon(null)
                      setCouponMessage('')
                      setCouponError('')
                    }}
                    placeholder="Enter your code"
                  />
                  <button type="button" disabled={couponApplying} onClick={applyCoupon}>
                    {couponApplying ? 'Checking…' : 'Apply'}
                  </button>
                </div>
                {couponError && <FeedbackMessage message={couponError} onDismiss={() => setCouponError('')} className="coupon-entry-error" />}
                {couponMessage && <FeedbackMessage message={couponMessage} onDismiss={() => setCouponMessage('')} variant="success" className="coupon-entry-success" />}
                {applicableCoupons.length > 0 && (
                  <div className="coupon-suggestions">
                    {applicableCoupons.map((coupon) => (
                      <button
                        type="button"
                        key={coupon.code}
                        disabled={couponApplying}
                        onClick={() => { setCouponCode(coupon.code); applyCoupon(coupon.code) }}
                      >
                        {coupon.code} · {coupon.discountPercent}% off
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="summary-line"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
              {appliedCoupon && <div className="summary-line coupon-discount-line"><span>Coupon ({appliedCoupon.code})</span><strong>-{formatPrice(couponDiscount)}</strong></div>}
              <div className="summary-line"><span>Delivery</span><strong>{deliveryFee === 0 ? 'Complimentary' : formatPrice(deliveryFee)}</strong></div>
              <div className="summary-line summary-total"><span>Total</span><strong>{formatPrice(orderTotal)}</strong></div>
            </aside>
          </div>
        )}
      </main>
    </StoreLayout>
  )
}

export default Checkout
