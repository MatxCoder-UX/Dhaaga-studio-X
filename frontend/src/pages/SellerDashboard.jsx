import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  BadgeCheck,
  CircleDollarSign,
  ClipboardList,
  Eye,
  EyeOff,
  LoaderCircle,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react'
import ImageCropUploader from '../components/ImageCropUploader'
import StoreLayout from '../components/StoreLayout'
import { apiRequest, formatPrice, getProductCategories, resolveMediaUrl } from '../lib/api'
import { productColorOptions } from '../lib/productOptions'

const emptyProduct = {
  name: '',
  department: 'menswear',
  category: '',
  brand: '',
  description: '',
  seoTitle: '',
  seoDescription: '',
  tags: '',
  features: '',
  uses: '',
  material: '',
  dimensions: '',
  careInstructions: '',
  colors: [],
  sizes: '',
  imageUrl: '',
  images: [],
  price: '',
  compareAtPrice: '',
  stock: '',
  isFeatured: false,
  isHotSale: false,
  saleDiscountPercent: '',
  saleStartsAt: '',
  saleEndsAt: '',
}

const itemStatusTransitions = {
  pending: 'confirmed',
  confirmed: 'shipped',
  shipped: 'delivered',
  delivered: '',
}

const formatSubmittedAt = (value) => value
  ? new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
  }).format(new Date(value))
  : 'Not recorded'

const createEmptyPurchaseForm = () => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return {
    supplierName: '',
    supplierPhone: '',
    supplierEmail: '',
    invoiceNumber: '',
    purchasedAt: date.toISOString().slice(0, 16),
    items: [{ productId: '', quantity: '1', unitCost: '', productSearch: '', productSearchOpen: false }],
    amountPaid: '0',
    paymentMethod: 'cash',
    paymentReference: '',
    notes: '',
  }
}

const SellerDashboard = () => {
  const [dashboard, setDashboard] = useState(null)
  const [departments, setDepartments] = useState([])
  const [categoryRequests, setCategoryRequests] = useState([])
  const [purchases, setPurchases] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiAdvice, setAiAdvice] = useState(null)
  const [aiNotice, setAiNotice] = useState('')
  const [categorySaving, setCategorySaving] = useState(false)
  const [purchaseSaving, setPurchaseSaving] = useState(false)
  const [workingKey, setWorkingKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(emptyProduct)
  const [couponEditorOpen, setCouponEditorOpen] = useState(false)
  const [couponForm, setCouponForm] = useState({ code: '', discountPercent: '', productIds: [], expiresAt: '' })
  const [categoryForm, setCategoryForm] = useState({ departmentName: '', subcategoryName: '' })
  const [purchaseForm, setPurchaseForm] = useState(createEmptyPurchaseForm)
  const [productSearch, setProductSearch] = useState('')
  const [paymentPurchase, setPaymentPurchase] = useState(null)
  const [supplierPayment, setSupplierPayment] = useState({ amount: '', method: 'cash', reference: '' })

  const loadDashboard = useCallback(async () => {
    const [data, purchaseData, categoryRequestData, catalog] = await Promise.all([
      apiRequest('/products/seller/dashboard', { auth: true }),
      apiRequest('/products/seller/purchases', { auth: true }),
      apiRequest('/products/seller/categories/requests', { auth: true }),
      getProductCategories(),
    ])
    setDashboard(data)
    setPurchases(purchaseData)
    setCategoryRequests(categoryRequestData)
    setDepartments(catalog)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest('/products/seller/dashboard', { auth: true }),
      getProductCategories(),
      apiRequest('/products/seller/categories/requests', { auth: true }),
      apiRequest('/products/seller/purchases', { auth: true }),
    ])
      .then(([data, catalog, categoryRequestData, purchaseData]) => {
        if (!active) return
        setDashboard(data)
        setDepartments(catalog)
        setCategoryRequests(categoryRequestData)
        setPurchases(purchaseData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      loadDashboard().catch((requestError) => setError(requestError.message))
    }, 30000)
    return () => window.clearInterval(timer)
  }, [loadDashboard])

  useEffect(() => {
    const refreshProducts = () => loadDashboard().catch((requestError) => setError(requestError.message))
    window.addEventListener('alpha-matx-product-updated', refreshProducts)
    return () => window.removeEventListener('alpha-matx-product-updated', refreshProducts)
  }, [loadDashboard])

  const currentDepartment = useMemo(
    () => departments.find(({ slug }) => slug === form.department),
    [departments, form.department],
  )
  const couponProducts = (dashboard?.products || []).filter((product) => product.approvalStatus !== 'rejected')
  const availablePurchaseProducts = dashboard?.products || []
  const displayedProducts = (dashboard?.products || []).filter((product) => {
    const query = productSearch.trim().toLowerCase()
    return !query || `${product.name} ${product.brand || ''} ${product.category || ''} ${product.department || ''} ${product.approvalStatus || ''}`
      .toLowerCase()
      .includes(query)
  })
  const supplierBalanceDue = purchases.reduce((sum, purchase) => sum + Number(purchase.balanceDue || 0), 0)

  const toLocalDateTimeValue = (value) => {
    const date = value ? new Date(value) : new Date()
    if (!Number.isFinite(date.getTime())) return ''
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
    return date.toISOString().slice(0, 16)
  }

  const openEditor = (product = null) => {
    if (editorOpen) {
      document.querySelector('.seller-editor')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      return
    }
    setEditingProduct(product)
    const saleEndTimestamp = Date.parse(product?.saleEndsAt || '')
    const hasCurrentSale = product?.isHotSale === true && saleEndTimestamp > Date.now()
    setForm(product ? {
      name: product.name || '',
      department: product.department || 'menswear',
      category: product.category || '',
      brand: product.brand || '',
      description: product.description || '',
      seoTitle: product.seoTitle || '',
      seoDescription: product.seoDescription || '',
      tags: (product.tags || []).join('\n'),
      features: (product.features || []).join('\n'),
      uses: (product.uses || []).join('\n'),
      material: product.material || '',
      dimensions: product.dimensions || '',
      careInstructions: product.careInstructions || '',
      colors: (product.colors || []).map((color) => ({
        name: color.name,
        hex: color.hex,
        isAvailable: color.isAvailable !== false,
      })),
      sizes: (product.sizes || []).join('\n'),
      imageUrl: product.imageUrl || '',
      images: Array.isArray(product.images) ? [...product.images] : [],
      price: String(product.price ?? ''),
      compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
      stock: String(product.stock ?? ''),
      isFeatured: product.isFeatured === true,
      isHotSale: hasCurrentSale,
      saleDiscountPercent: hasCurrentSale && product.saleDiscountPercent ? String(product.saleDiscountPercent) : '',
      saleStartsAt: hasCurrentSale ? toLocalDateTimeValue(product.saleStartsAt) : toLocalDateTimeValue(new Date()),
      saleEndsAt: hasCurrentSale ? toLocalDateTimeValue(product.saleEndsAt) : toLocalDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    } : {
      ...emptyProduct,
      department: departments[0]?.slug || 'menswear',
      category: departments[0]?.subcategories?.[0]?.name || '',
      saleStartsAt: toLocalDateTimeValue(new Date()),
      saleEndsAt: toLocalDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    })
    setError('')
    setNotice('')
    setAiAdvice(null)
    setAiNotice('')
    setEditorOpen(true)
    window.requestAnimationFrame(() => document.querySelector('.seller-editor')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }

  const closeEditor = () => {
    if (saving || aiBusy) return
    setEditorOpen(false)
    setEditingProduct(null)
  }

  const autoFillProductCopy = async () => {
    const details = [
      form.description,
      form.material && `Material: ${form.material}`,
      form.dimensions && `Dimensions: ${form.dimensions}`,
      form.features && `Features: ${form.features}`,
      form.uses && `Suggested uses: ${form.uses}`,
      form.careInstructions && `Care: ${form.careInstructions}`,
      form.category && `Category: ${form.category}`,
    ].filter(Boolean).join('\n')
    if (!form.name.trim() || !details.trim()) {
      setError('Enter a product name and some accurate product details before using AI autofill.')
      return
    }

    setAiBusy(true)
    setError('')
    setAiNotice('')
    setAiAdvice(null)
    try {
      const copy = await apiRequest('/ai/seller/product-copy', {
        method: 'POST',
        auth: true,
        body: { productName: form.name, details },
      })
      setForm((current) => ({
        ...current,
        name: copy.title || current.name,
        description: copy.description || current.description,
        tags: Array.isArray(copy.tags) ? copy.tags.join('\n') : current.tags,
        seoTitle: copy.seoTitle || current.seoTitle,
        seoDescription: copy.seoDescription || current.seoDescription,
      }))
      setAiNotice('AI listing copy is ready. Review every detail before submitting.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setAiBusy(false)
    }
  }

  const checkProductListing = async () => {
    setAiBusy(true)
    setError('')
    setAiNotice('')
    setAiAdvice(null)
    try {
      const advice = await apiRequest('/ai/seller/product-check', {
        method: 'POST',
        auth: true,
        body: {
          name: form.name,
          description: form.description,
          department: form.department,
          category: form.category,
          price: Number(form.price),
          imageUrl: form.imageUrl,
        },
      })
      setAiAdvice(advice)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setAiBusy(false)
    }
  }

  const submitProduct = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const path = editingProduct
        ? `/products/seller/${editingProduct._id}`
        : '/products/seller'
      const result = await apiRequest(path, {
        method: editingProduct ? 'PATCH' : 'POST',
        auth: true,
        body: {
          ...form,
          price: Number(form.price),
          compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : 0,
          stock: Number(form.stock),
          images: form.images,
          saleDiscountPercent: form.isHotSale ? Number(form.saleDiscountPercent) : 0,
          saleStartsAt: form.isHotSale ? new Date(form.saleStartsAt).toISOString() : '',
          saleEndsAt: form.isHotSale ? new Date(form.saleEndsAt).toISOString() : '',
        },
      })
      setNotice(result.message)
      setEditorOpen(false)
      setEditingProduct(null)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const openCouponEditor = () => {
    setCouponForm({ code: '', discountPercent: '', productIds: [], expiresAt: '' })
    setError('')
    setNotice('')
    setCouponEditorOpen(true)
  }

  const closeCouponEditor = () => {
    if (saving) return
    setCouponEditorOpen(false)
  }

  const submitCoupon = async (event) => {
    event.preventDefault()
    if (!couponForm.productIds.length) {
      setError('Select at least one of your products for this coupon.')
      setNotice('')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/coupons/seller', {
        method: 'POST',
        auth: true,
        body: {
          ...couponForm,
          discountPercent: Number(couponForm.discountPercent),
          expiresAt: couponForm.expiresAt ? new Date(couponForm.expiresAt).toISOString() : '',
        },
      })
      setNotice(result.message)
      setCouponEditorOpen(false)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const submitCategoryRequest = async (event) => {
    event.preventDefault()
    setCategorySaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/products/seller/categories/requests', {
        method: 'POST',
        auth: true,
        body: categoryForm,
      })
      setNotice(result.message)
      setCategoryForm({ departmentName: '', subcategoryName: '' })
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCategorySaving(false)
    }
  }

  const submitSupplierPurchase = async (event) => {
    event.preventDefault()
    if (purchaseForm.items.some((item) => !item.productId)) {
      setError('Choose an existing product from the search results for every purchase item.')
      setNotice('')
      return
    }
    setPurchaseSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/products/seller/purchases', {
        method: 'POST',
        auth: true,
        body: {
          ...purchaseForm,
          purchasedAt: new Date(purchaseForm.purchasedAt).toISOString(),
          amountPaid: Number(purchaseForm.amountPaid),
          items: purchaseForm.items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            unitCost: Number(item.unitCost),
          })),
        },
      })
      setNotice(result.message)
      setPurchaseForm(createEmptyPurchaseForm())
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setPurchaseSaving(false)
    }
  }

  const updatePurchaseItem = (index, key, value) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index
        ? {
          ...item,
          [key]: value,
          ...(key === 'productSearch' ? { productId: '', productSearchOpen: true } : {}),
        }
        : item),
    }))
  }

  const selectPurchaseProduct = (index, product) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index
        ? { ...item, productId: product._id, productSearch: product.name, productSearchOpen: false }
        : item),
    }))
  }

  const setPurchaseProductSearchOpen = (index, isOpen) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, productSearchOpen: isOpen } : item
      )),
    }))
  }

  const toggleProductColor = (option) => {
    setForm((current) => {
      const alreadySelected = current.colors.some((color) => color.name === option.name)
      return {
        ...current,
        colors: alreadySelected
          ? current.colors.filter((color) => color.name !== option.name)
          : [...current.colors, { ...option, isAvailable: true }],
      }
    })
  }

  const setProductColorAvailability = (colorName, isAvailable) => {
    setForm((current) => ({
      ...current,
      colors: current.colors.map((color) => (
        color.name === colorName ? { ...color, isAvailable } : color
      )),
    }))
  }

  const recordSupplierPayment = async (event) => {
    event.preventDefault()
    if (!paymentPurchase) return
    setPurchaseSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/products/seller/purchases/${paymentPurchase._id}/payments`, {
        method: 'POST',
        auth: true,
        body: {
          amount: Number(supplierPayment.amount),
          method: supplierPayment.method,
          reference: supplierPayment.reference,
        },
      })
      setNotice(result.message)
      setPaymentPurchase(null)
      setSupplierPayment({ amount: '', method: 'cash', reference: '' })
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setPurchaseSaving(false)
    }
  }

  const changeCouponStatus = async (coupon) => {
    setWorkingKey(`coupon-${coupon._id}`)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/coupons/seller/${coupon._id}`, {
        method: 'PATCH',
        auth: true,
        body: { isActive: !coupon.isActive },
      })
      setNotice(result.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingKey('')
    }
  }

  const changeVisibility = async (product) => {
    const isActive = !product.isActive
    if (!isActive && !window.confirm(`Unpublish “${product.name}”? Past order records will remain available.`)) return
    setWorkingKey(`product-${product._id}`)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/products/seller/${product._id}/visibility`, {
        method: 'PATCH',
        auth: true,
        body: { isActive },
      })
      setNotice(result.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingKey('')
    }
  }

  const changeItemStatus = async (order, item, status) => {
    if (!status) return
    const key = `${order._id}-${item.product}`
    setWorkingKey(key)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/orders/seller/${order._id}/products/${item.product}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status },
      })
      setNotice(result.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingKey('')
    }
  }

  const metrics = dashboard?.metrics
  const salePrice = Number(form.price) * (100 - Number(form.saleDiscountPercent)) / 100
  const validSalePreview = form.isHotSale
    && Number.isFinite(salePrice)
    && salePrice > 0
    && Number(form.saleDiscountPercent) > 0
    && Number(form.saleDiscountPercent) <= 100

  return (
    <StoreLayout>
      <main className="seller-page">
        <header className="seller-page-heading">
          <div>
            <p className="eyebrow">Dhaaga Studio / Seller workspace</p>
            <h1>Seller dashboard</h1>
            <p>Manage your listings, follow your orders, and keep an eye on stock and payouts.</p>
          </div>
          <button type="button" className="primary-button" onClick={() => openEditor()} disabled={!departments.length}>
            <Plus size={16} /> Add a product
          </button>
        </header>

        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-success" role="status">{notice}</p>}

        {loading ? (
          <div className="seller-loading"><LoaderCircle className="spin" size={20} /> Loading your seller workspace…</div>
        ) : dashboard && (
          <>
            <section className="seller-metrics" aria-label="Seller performance">
              <article><Package size={19} /><span>Products</span><strong>{dashboard.productCount}</strong></article>
              <article><ClipboardList size={19} /><span>Orders</span><strong>{metrics.orderCount}</strong></article>
              <article><Truck size={19} /><span>Units sold</span><strong>{metrics.unitsSold}</strong></article>
              <article><CircleDollarSign size={19} /><span>Gross sales</span><strong>{formatPrice(metrics.grossSales, 'PKR')}</strong></article>
              <article><CircleDollarSign size={19} /><span>Ready for manual payout</span><strong>{formatPrice(metrics.pendingPayout, 'PKR')}</strong></article>
              <article><CircleDollarSign size={19} /><span>Awaiting customer payment</span><strong>{formatPrice(metrics.awaitingPayment, 'PKR')}</strong></article>
              <article><CircleDollarSign size={19} /><span>Commission accrued</span><strong>{formatPrice(metrics.commissionTotal, 'PKR')}</strong></article>
              <article><CircleDollarSign size={19} /><span>Already paid out</span><strong>{formatPrice(metrics.settledPayout, 'PKR')}</strong></article>
            </section>

            <div className="seller-policy-note">
              <CircleDollarSign size={17} />
              <p>New listings and edits need administrator approval before appearing in the shop. Dhaaga retains a <strong>5% commission</strong>; payouts are recorded manually after payment and delivery are confirmed.</p>
            </div>

            <section className="seller-content-section">
              <div className="seller-section-heading"><div><p className="eyebrow">Store taxonomy</p><h2>Category requests</h2></div><span>{categoryRequests.filter(({ status }) => status === 'pending').length} pending</span></div>
              <p className="seller-muted">Request a department and subcategory. They become available for your products after the administrator approves them.</p>
              <form className="seller-category-request-form" onSubmit={submitCategoryRequest}>
                <label>Department / main category<input required minLength="2" maxLength="60" value={categoryForm.departmentName} onChange={(event) => setCategoryForm({ ...categoryForm, departmentName: event.target.value })} /></label>
                <label>Subcategory<input required minLength="2" maxLength="60" value={categoryForm.subcategoryName} onChange={(event) => setCategoryForm({ ...categoryForm, subcategoryName: event.target.value })} /></label>
                <button className="secondary-button" type="submit" disabled={categorySaving}>{categorySaving ? 'Sending…' : 'Request approval'}</button>
              </form>
              {categoryRequests.length > 0 && (
                <ul className="seller-category-request-list">
                  {categoryRequests.map((request) => <li key={request._id}>
                    <span><strong>{request.departmentName} / {request.subcategoryName}</strong>{request.reviewNote && <small>{request.reviewNote}</small>}</span>
                    <span className={`seller-status ${request.status === 'approved' ? 'is-live' : ''}`}>{request.status}</span>
                  </li>)}
                </ul>
              )}
            </section>

            <section className="seller-content-section">
              <div className="seller-section-heading">
                <div><p className="eyebrow">Your catalog</p><h2>Products</h2></div>
                <span>{dashboard.products.length} shown</span>
              </div>
              {dashboard.products.length ? (
                <>
                  <label className="seller-product-search">
                    <Search size={15} aria-hidden="true" />
                    <input type="search" aria-label="Search your products" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Search your products..." />
                  </label>
                  {displayedProducts.length ? <div className="seller-product-grid">
                  {displayedProducts.map((product) => (
                    <article className="seller-product-card" key={product._id}>
                      <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                      <div className="seller-product-copy">
                        <div className="seller-product-title">
                          <h3>{product.name}</h3>
                          <span className={product.approvalStatus === 'approved' || !product.approvalStatus ? 'seller-status is-live' : 'seller-status'}>
                            {product.approvalStatus === 'pending' ? 'Awaiting approval' : product.approvalStatus === 'rejected' ? 'Rejected' : product.isActive ? 'Published' : 'Unpublished'}
                          </span>
                        </div>
                        <p>{product.category} · Stock: {product.stock}</p>
                        <strong>{formatPrice(product.price, 'PKR')}</strong>
                        <small className="seller-approval-note">Submitted {formatSubmittedAt(product.submittedAt || product.createdAt)}</small>
                        {(product.rejectionReason || product.approvalNote) && <small className="seller-approval-note">{product.rejectionReason || product.approvalNote}</small>}
                        {(product.isFeatured || product.isHotSale) && (
                          <div className="seller-product-promotions">
                            {product.isFeatured && <span>Most Recommended</span>}
                            {product.isHotSale && <span>Hot Sale · {product.saleDiscountPercent}%</span>}
                          </div>
                        )}
                        <div className="seller-product-actions">
                          <button type="button" className="secondary-button" onClick={() => openEditor(product)}><Pencil size={14} /> Edit</button>
                          <button type="button" className="secondary-button" disabled={workingKey === `product-${product._id}` || ['pending', 'rejected'].includes(product.approvalStatus)} onClick={() => changeVisibility(product)}>
                            {product.isActive ? <EyeOff size={14} /> : <Eye size={14} />}
                            {product.isActive ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                  </div> : <p className="seller-muted">No products match that search.</p>}
                </>
              ) : (
                <div className="seller-empty"><Package size={22} /><h3>Your catalog starts here</h3><p>Add your first product and submit it for administrator approval.</p></div>
              )}
              {!productSearch.trim() && dashboard.productCount > dashboard.products.length && <p className="seller-list-limit">Showing the latest {dashboard.products.length} of {dashboard.productCount} products.</p>}
            </section>

            <section className="seller-content-section">
              <div className="seller-section-heading">
                <div><p className="eyebrow">Product offers</p><h2>Coupons</h2></div>
                <button type="button" className="secondary-button" onClick={openCouponEditor} disabled={!couponProducts.length}>
                  <Plus size={14} /> Create coupon
                </button>
              </div>
              <p className="seller-muted">Coupons apply only to the published products you select, never to another seller’s catalog.</p>
              {dashboard.coupons?.length ? (
                <div className="seller-coupon-list">
                  {dashboard.coupons.map((coupon) => (
                    <article key={coupon._id}>
                      <div>
                        <strong>{coupon.code}</strong>
                        <span>{coupon.discountPercent}% off · {coupon.productIds.length} product{coupon.productIds.length === 1 ? '' : 's'}</span>
                        <small>{coupon.expiresAt ? `Expires ${new Date(coupon.expiresAt).toLocaleString()}` : 'No expiry date'}</small>
                      </div>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={workingKey === `coupon-${coupon._id}`}
                        onClick={() => changeCouponStatus(coupon)}
                      >
                        {coupon.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="seller-empty"><h3>No coupons yet</h3><p>Create a coupon and limit it to one or more of your published products.</p></div>
              )}
            </section>

            <section className="seller-content-section">
              <div className="seller-section-heading">
                <div><p className="eyebrow">Inventory &amp; payables</p><h2>My suppliers</h2></div>
                <span>Balance due: {formatPrice(supplierBalanceDue, 'PKR')}</span>
              </div>
              <p className="seller-muted">Record stock bought from your suppliers. Each purchase updates only your product inventory and keeps its payments and remaining balance.</p>
              {availablePurchaseProducts.length ? (
                <form className="seller-vendor-purchase-form" onSubmit={submitSupplierPurchase}>
                  <label>Supplier / company<input required maxLength="120" value={purchaseForm.supplierName} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierName: event.target.value })} /></label>
                  <label>Supplier phone<input type="tel" maxLength="30" value={purchaseForm.supplierPhone} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierPhone: event.target.value })} /></label>
                  <label>Supplier email<input type="email" maxLength="254" value={purchaseForm.supplierEmail} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierEmail: event.target.value })} /></label>
                  <label>Invoice number<input maxLength="80" value={purchaseForm.invoiceNumber} onChange={(event) => setPurchaseForm({ ...purchaseForm, invoiceNumber: event.target.value })} /></label>
                  <label>Purchase date<input type="datetime-local" required value={purchaseForm.purchasedAt} onChange={(event) => setPurchaseForm({ ...purchaseForm, purchasedAt: event.target.value })} /></label>
                  <fieldset className="supplier-items-field seller-supplier-items">
                    <legend>Products purchased</legend>
                    {purchaseForm.items.map((item, index) => {
                      const selectedProduct = availablePurchaseProducts.find((product) => product._id === item.productId)
                      const query = (item.productSearch || '').trim().toLowerCase()
                      const matchingProducts = query
                        ? availablePurchaseProducts.filter((product) => (
                          `${product.name} ${product.brand || ''} ${product.category || ''} ${product.department || ''}`
                            .toLowerCase()
                            .includes(query)
                        )).slice(0, 8)
                        : []
                      const resultsId = `seller-supplier-product-results-${index}`

                      return (
                        <div className="supplier-item-row" key={`seller-supplier-item-${index}`}>
                          <div className="supplier-product-field">
                            <label htmlFor={`seller-supplier-product-search-${index}`}>Product</label>
                            <div
                              className="supplier-product-picker seller-supplier-product-picker"
                              onBlur={(event) => {
                                if (!event.currentTarget.contains(event.relatedTarget)) {
                                  setPurchaseProductSearchOpen(index, false)
                                }
                              }}
                            >
                              <Search size={15} aria-hidden="true" />
                              <input
                                id={`seller-supplier-product-search-${index}`}
                                type="search"
                                required
                                autoComplete="off"
                                value={item.productSearch || selectedProduct?.name || ''}
                                placeholder="Search your products..."
                                role="combobox"
                                aria-autocomplete="list"
                                aria-expanded={item.productSearchOpen}
                                aria-controls={item.productSearchOpen ? resultsId : undefined}
                                aria-required="true"
                                aria-invalid={!item.productId && Boolean(item.productSearch)}
                                onFocus={() => setPurchaseProductSearchOpen(index, true)}
                                onChange={(event) => updatePurchaseItem(index, 'productSearch', event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Escape') {
                                    setPurchaseProductSearchOpen(index, false)
                                  } else if (event.key === 'Enter' && matchingProducts.length > 0) {
                                    event.preventDefault()
                                    selectPurchaseProduct(index, matchingProducts[0])
                                  }
                                }}
                              />
                              {item.productSearchOpen && (
                                <div className="supplier-product-results" id={resultsId} role="listbox" aria-label="Matching seller products">
                                  {!query ? (
                                    <p>Type a product name to search your catalog.</p>
                                  ) : matchingProducts.length > 0 ? matchingProducts.map((product) => (
                                    <button
                                      type="button"
                                      role="option"
                                      aria-selected={product._id === item.productId}
                                      key={product._id}
                                      onMouseDown={(event) => event.preventDefault()}
                                      onClick={() => selectPurchaseProduct(index, product)}
                                    >
                                      <span>{product.name}</span>
                                      <small>Stock {product.stock}</small>
                                    </button>
                                  )) : <p>No matching products found.</p>}
                                </div>
                              )}
                            </div>
                            {!item.productId && item.productSearch && <small className="supplier-product-hint">Choose an existing product from the search results.</small>}
                          </div>
                          <label>Quantity<input type="number" required min="1" max="100000" step="1" value={item.quantity} onChange={(event) => updatePurchaseItem(index, 'quantity', event.target.value)} /></label>
                          <label>Unit cost (PKR)<input type="number" required min="0" max="100000000" step="0.01" value={item.unitCost} onChange={(event) => updatePurchaseItem(index, 'unitCost', event.target.value)} /></label>
                          {purchaseForm.items.length > 1 && <button className="small-action danger supplier-remove-item" type="button" onClick={() => setPurchaseForm({ ...purchaseForm, items: purchaseForm.items.filter((_, itemIndex) => itemIndex !== index) })} aria-label="Remove purchase item"><Trash2 size={14} /><span>Remove</span></button>}
                        </div>
                      )
                    })}
                    <button className="text-button supplier-add-item" type="button" onClick={() => setPurchaseForm({ ...purchaseForm, items: [...purchaseForm.items, { productId: '', quantity: '1', unitCost: '', productSearch: '', productSearchOpen: false }] })}><Plus size={14} /> Add another product</button>
                  </fieldset>
                  <label>Paid now (PKR)<input type="number" required min="0" step="0.01" value={purchaseForm.amountPaid} onChange={(event) => setPurchaseForm({ ...purchaseForm, amountPaid: event.target.value })} /></label>
                  <label>Payment method<select value={purchaseForm.paymentMethod} onChange={(event) => setPurchaseForm({ ...purchaseForm, paymentMethod: event.target.value })}>
                    <option value="cash">Cash</option><option value="bank">Bank</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="other">Other</option>
                  </select></label>
                  <label>Payment reference<input maxLength="100" value={purchaseForm.paymentReference} onChange={(event) => setPurchaseForm({ ...purchaseForm, paymentReference: event.target.value })} /></label>
                  <label className="seller-vendor-notes">Notes<textarea rows="2" maxLength="1000" value={purchaseForm.notes} onChange={(event) => setPurchaseForm({ ...purchaseForm, notes: event.target.value })} /></label>
                  <button className="primary-button" type="submit" disabled={purchaseSaving}>{purchaseSaving ? 'Saving purchase…' : 'Record purchase & add stock'}</button>
                </form>
              ) : <p className="seller-muted">Add a product before recording a supplier purchase.</p>}
              <div className="seller-vendor-purchase-list">
                {purchases.map((purchase) => (
                  <article className="seller-vendor-purchase" key={purchase._id}>
                    <header><div><strong>{purchase.supplierName}</strong><small>{[purchase.supplierPhone, purchase.supplierEmail].filter(Boolean).join(' · ') || 'No supplier contact details'}</small><small>{purchase.invoiceNumber || 'No invoice'} · {new Date(purchase.purchasedAt).toLocaleString()}</small></div><strong className={purchase.balanceDue > 0 ? 'seller-balance-due' : 'seller-paid'}>{purchase.balanceDue > 0 ? `${formatPrice(purchase.balanceDue, 'PKR')} due` : 'Paid'}</strong></header>
                    <ul>{purchase.items.map((item, index) => <li key={`${purchase._id}-${index}`}>{item.productName || item.product?.name || 'Product'} × {item.quantity} · {formatPrice(item.lineTotal, 'PKR')} total · {formatPrice(item.unitCost, 'PKR')} per unit</li>)}</ul>
                    <div className="seller-vendor-purchase-totals"><span>Total <strong>{formatPrice(purchase.total, 'PKR')}</strong></span><span>Paid <strong>{formatPrice(purchase.amountPaid, 'PKR')}</strong></span></div>
                    {purchase.payments?.map((payment, index) => <small className="seller-vendor-payment" key={`${purchase._id}-payment-${index}`}>{formatPrice(payment.amount, 'PKR')} · {payment.method} · {new Date(payment.paidAt).toLocaleString()}{payment.reference ? ` · Ref ${payment.reference}` : ''}</small>)}
                    {purchase.balanceDue > 0 && <button type="button" className="secondary-button" onClick={() => {
                      setPaymentPurchase(purchase)
                      setSupplierPayment({ amount: '', method: 'cash', reference: '' })
                    }}>Record supplier payment</button>}
                  </article>
                ))}
                {!purchases.length && <p className="seller-muted">Your supplier purchase and payment history will appear here.</p>}
              </div>
            </section>

            <section className="seller-two-column">
              <div className="seller-content-section">
                <div className="seller-section-heading"><div><p className="eyebrow">Stock watch</p><h2>Running low</h2></div><span>{metrics.lowStockCount} products</span></div>
                {dashboard.lowStockProducts.length ? (
                  <ul className="seller-simple-list">
                    {dashboard.lowStockProducts.map((product) => <li key={product._id}>
                      <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                      <span>{product.name}</span>
                      <strong>{product.stock} left</strong>
                    </li>)}
                  </ul>
                ) : <p className="seller-muted">No published products are at or below 5 in stock.</p>}
              </div>
              <div className="seller-content-section">
                <div className="seller-section-heading"><div><p className="eyebrow">Best sellers</p><h2>Top products</h2></div></div>
                {dashboard.topProducts.length ? (
                  <ol className="seller-simple-list seller-ranked-list">
                    {dashboard.topProducts.map((product) => <li key={product._id}>
                      <span>{product.name}<small>{product.orderCount} orders</small></span>
                      <strong>{product.unitsSold} sold</strong>
                    </li>)}
                  </ol>
                ) : <p className="seller-muted">Your top-selling products will appear after an order is placed.</p>}
              </div>
            </section>

            <section className="seller-content-section">
              <div className="seller-section-heading"><div><p className="eyebrow">Fulfilment</p><h2>Your orders</h2></div><span>Latest {dashboard.orders.length}</span></div>
              {dashboard.orders.length ? (
                <div className="seller-orders-list">
                  {dashboard.orders.map((order) => (
                    <article className="seller-order-card" key={order._id}>
                      <header>
                        <div><p className="eyebrow">{order.orderNumber}</p><h3>{order.customerName}</h3><small>{new Date(order.createdAt).toLocaleString()}</small></div>
                        <div className="seller-order-payment"><span className={`seller-status ${order.paymentStatus === 'paid' ? 'is-live' : ''}`}>{order.paymentStatus}</span><small>Store order: {order.status}</small></div>
                      </header>
                      <div className="seller-order-delivery">
                        <strong>Delivery details</strong>
                        <span>{order.shippingAddress.fullName} · {order.shippingAddress.phone}</span>
                        <span>{order.shippingAddress.address}, {order.shippingAddress.city} {order.shippingAddress.postalCode}</span>
                      </div>
                      <div className="seller-order-items">
                        {order.items.map((item, index) => {
                          const nextStatus = itemStatusTransitions[item.fulfillmentStatus] || ''
                          const itemKey = `${order._id}-${item.product}`
                          return (
                            <div className="seller-order-item" key={`${item.product}-${index}`}>
                              <img src={resolveMediaUrl(item.imageUrl)} alt="" />
                              <div><strong>{item.name}</strong><span>{item.color?.name ? `${item.color.name} · ` : ''}{item.size ? `${item.size} · ` : ''}Qty {item.quantity}</span><small>{formatPrice(item.price * item.quantity, order.currency || 'PKR')}</small></div>
                              <label>
                                <span>Item fulfilment</span>
                                <select
                                  value={item.fulfillmentStatus}
                                  disabled={!nextStatus || order.status === 'cancelled' || workingKey === itemKey}
                                  onChange={(event) => changeItemStatus(order, item, event.target.value)}
                                  aria-label={`Update ${item.name} fulfilment`}
                                >
                                  <option value={item.fulfillmentStatus}>{item.fulfillmentStatus}</option>
                                  {nextStatus && <option value={nextStatus}>{nextStatus}</option>}
                                </select>
                              </label>
                            </div>
                          )
                        })}
                      </div>
                      <footer>
                        <span>Estimated seller payout: {formatPrice(order.settlement?.payoutAmount || 0, order.currency || 'PKR')}</span>
                        <small>{order.settlement?.status === 'settled' ? 'Settled manually' : order.paymentStatus === 'paid' ? 'Awaiting admin settlement' : 'Awaiting customer payment'}</small>
                      </footer>
                    </article>
                  ))}
                </div>
              ) : <p className="seller-muted">Orders containing your products will appear here.</p>}
            </section>

            <section className="seller-content-section">
              <div className="seller-section-heading"><div><p className="eyebrow">Customer care</p><h2>Order-linked complaints</h2></div><MessageCircle size={18} /></div>
              <p className="seller-muted">These concerns are linked to your recent orders. The store administrator handles customer replies and resolution.</p>
              {dashboard.complaints.length ? (
                <div className="seller-complaints-list">
                  {dashboard.complaints.map((complaint) => <article key={complaint._id}>
                    <div><strong>{complaint.subject}</strong><span>{complaint.orderNumber} · {new Date(complaint.createdAt).toLocaleDateString()}</span></div>
                    <span className="seller-status">{complaint.status.replace(/_/g, ' ')}</span>
                    <p>{complaint.message}</p>
                  </article>)}
                </div>
              ) : <p className="seller-muted">No complaints are linked to your recent orders.</p>}
            </section>
          </>
        )}

        {editorOpen && (
          <div className="seller-editor-backdrop">
            <section className="seller-editor" role="dialog" aria-modal="true" aria-labelledby="seller-editor-title">
              <header><div><p className="eyebrow">{editingProduct ? 'Update listing' : 'New listing'}</p><h2 id="seller-editor-title">{editingProduct ? 'Edit your product' : 'Add a product'}</h2></div><button type="button" className="icon-button" disabled={saving} onClick={closeEditor} aria-label="Close product form">×</button></header>
              <form onSubmit={submitProduct}>
                <label>Product name<input required maxLength="140" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
                <div className="seller-ai-actions">
                  <button type="button" className="secondary-button" disabled={aiBusy || !form.name.trim()} onClick={autoFillProductCopy}>
                    {aiBusy ? <LoaderCircle className="spin" size={14} /> : <Sparkles size={14} />}
                    {aiBusy ? 'Working…' : 'Auto-Fill with Alpha_MATX AI'}
                  </button>
                  <button type="button" className="secondary-button" disabled={aiBusy || !form.name.trim() || !form.price} onClick={checkProductListing}>
                    <BadgeCheck size={14} /> Pre-check listing &amp; price
                  </button>
                </div>
                {aiNotice && <p className="seller-ai-result" role="status">{aiNotice}</p>}
                {aiAdvice && (
                  <section className="seller-ai-result" aria-live="polite">
                    <strong>Alpha_MATX preflight</strong>
                    <p>{aiAdvice.advice}</p>
                    {aiAdvice.priceGuide && <small>Similar approved products: {formatPrice(aiAdvice.priceGuide.minimum, 'PKR')} – {formatPrice(aiAdvice.priceGuide.maximum, 'PKR')} ({aiAdvice.priceGuide.comparableCount} listings)</small>}
                    {aiAdvice.missingItems?.length > 0 && <ul>{aiAdvice.missingItems.map((item) => <li key={item}>{item}</li>)}</ul>}
                    <small>AI feedback is advisory; the administrator makes the final approval decision.</small>
                  </section>
                )}
                <div className="seller-form-row">
                  <label>Department<select required value={form.department} onChange={(event) => {
                    const department = departments.find(({ slug }) => slug === event.target.value)
                    setForm({ ...form, department: event.target.value, category: department?.subcategories?.[0]?.name || '' })
                  }}>{departments.map((department) => <option key={department.slug} value={department.slug}>{department.name}</option>)}</select></label>
                  <label>Category<select required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{(currentDepartment?.subcategories || []).map((category) => <option key={category.slug} value={category.name}>{category.name}</option>)}</select></label>
                </div>
                <div className="seller-form-row">
                  <label>Price (PKR)<input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
                  <label>Stock quantity<input required type="number" min="0" step="1" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></label>
                </div>
                <div className="seller-form-row">
                  <label>Brand or maker<input maxLength="100" value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} /></label>
                  <label>Compare-at price (optional)<input type="number" min="0" step="0.01" value={form.compareAtPrice} onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })} /></label>
                </div>
                <label className="seller-checkbox">
                  <input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })} />
                  Add to Most Recommended
                </label>
                <fieldset className="seller-sale-settings">
                  <legend>Sale &amp; promotion schedule</legend>
                  <label className="seller-checkbox">
                    <input type="checkbox" checked={form.isHotSale} onChange={(event) => setForm({ ...form, isHotSale: event.target.checked })} />
                    <span><strong>Enable this product’s sale</strong><small>Sale pricing applies only within the selected dates.</small></span>
                  </label>
                  {form.isHotSale && (
                    <div className="seller-sale-content">
                      <div className="seller-sale-fields">
                        <label>Discount (%)<input type="number" min="1" max="100" step="1" required value={form.saleDiscountPercent} onChange={(event) => setForm({ ...form, saleDiscountPercent: event.target.value })} /></label>
                        <label>Sale starts<input type="datetime-local" required value={form.saleStartsAt} onChange={(event) => setForm({ ...form, saleStartsAt: event.target.value })} /></label>
                        <label>Sale ends<input type="datetime-local" required min={form.saleStartsAt || undefined} value={form.saleEndsAt} onChange={(event) => setForm({ ...form, saleEndsAt: event.target.value })} /></label>
                      </div>
                      {validSalePreview && <p className="seller-sale-preview"><strong>{formatPrice(salePrice, 'PKR')}</strong><del>{formatPrice(Number(form.price), 'PKR')}</del><span>Customer price during sale</span></p>}
                      <small className="seller-sale-note">When the schedule ends, the product automatically returns to its regular price.</small>
                    </div>
                  )}
                </fieldset>
                <label>Description<textarea required maxLength="3000" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
                <label>Search tags, one per line<textarea rows="2" maxLength="400" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} /></label>
                <div className="seller-form-row">
                  <label>SEO title (optional)<input maxLength="140" value={form.seoTitle} onChange={(event) => setForm({ ...form, seoTitle: event.target.value })} /></label>
                  <label>SEO description (optional)<textarea rows="2" maxLength="320" value={form.seoDescription} onChange={(event) => setForm({ ...form, seoDescription: event.target.value })} /></label>
                </div>
                <ImageCropUploader
                  value={form.imageUrl}
                  onChange={(imageUrl) => setForm((current) => ({ ...current, imageUrl }))}
                  uploadPath="/products/seller/image"
                  label="Product image"
                  required
                />
                <fieldset className="editor-wide product-gallery-editor">
                  <legend>Additional product images</legend>
                  <p>Add up to 8 extra angles for your listing.</p>
                  <div className="product-gallery-editor-list">
                    {form.images.map((imageUrl, index) => (
                      <div className="product-gallery-editor-item" key={`seller-gallery-image-${index}`}>
                        <ImageCropUploader
                          value={imageUrl}
                          onChange={(nextImageUrl) => setForm((current) => ({
                            ...current,
                            images: current.images.map((image, imageIndex) => imageIndex === index ? nextImageUrl : image),
                          }))}
                          uploadPath="/products/seller/image"
                          label={`Gallery image ${index + 1}`}
                        />
                        <button
                          className="product-gallery-remove"
                          type="button"
                          aria-label={`Remove gallery image ${index + 1}`}
                          onClick={() => setForm((current) => ({
                            ...current,
                            images: current.images.filter((_, imageIndex) => imageIndex !== index),
                          }))}
                        >
                          <Trash2 size={15} /> Remove
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    className="secondary-button product-gallery-add"
                    type="button"
                    disabled={form.images.length >= 8}
                    onClick={() => setForm((current) => ({ ...current, images: [...current.images, ''] }))}
                  >
                    <Plus size={15} /> Add gallery image
                  </button>
                </fieldset>
                <fieldset className="editor-wide product-color-picker">
                  <legend>Product colors</legend>
                  <p>Select the colors offered and set each color’s availability.</p>
                  <div className="product-color-options">
                    {productColorOptions.map((option) => {
                      const selectedColor = form.colors.find((color) => color.name === option.name)
                      return (
                        <div className={selectedColor ? 'product-color-option selected' : 'product-color-option'} key={option.name}>
                          <label className="product-color-choice">
                            <input type="checkbox" checked={Boolean(selectedColor)} onChange={() => toggleProductColor(option)} />
                            <span className="admin-color-swatch" style={{ backgroundColor: option.hex }} />
                            <span>{option.name}</span>
                          </label>
                          {selectedColor && (
                            <label className="product-color-availability">
                              Availability
                              <select
                                value={selectedColor.isAvailable ? 'available' : 'unavailable'}
                                onChange={(event) => setProductColorAvailability(option.name, event.target.value === 'available')}
                              >
                                <option value="available">Available</option>
                                <option value="unavailable">Not available</option>
                              </select>
                            </label>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </fieldset>
                <div className="seller-form-row">
                  <label>Sizes, one per line<input value={form.sizes} onChange={(event) => setForm({ ...form, sizes: event.target.value })} placeholder="S, M, L, XL" /></label>
                  <label>Material<input maxLength="250" value={form.material} onChange={(event) => setForm({ ...form, material: event.target.value })} /></label>
                </div>
                <label>Ways to use<textarea rows="3" maxLength="2160" value={form.uses} onChange={(event) => setForm({ ...form, uses: event.target.value })} placeholder="One suggested use per line" /></label>
                <label>Dimensions<input maxLength="250" value={form.dimensions} onChange={(event) => setForm({ ...form, dimensions: event.target.value })} /></label>
                <label>Features, one per line<textarea rows="3" value={form.features} onChange={(event) => setForm({ ...form, features: event.target.value })} /></label>
                <label>Care instructions<input maxLength="500" value={form.careInstructions} onChange={(event) => setForm({ ...form, careInstructions: event.target.value })} /></label>
                {error && <p className="form-error" role="alert">{error}</p>}
                <p className="seller-editor-note"><AlertTriangle size={15} /> Submitting a new listing or edit sends it to the administrator for approval. Approved sale schedules apply only within their selected dates.</p>
                <footer><button className="secondary-button" type="button" disabled={saving} onClick={closeEditor}>Cancel</button><button className="primary-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle className="spin" size={15} /> Saving…</> : editingProduct ? 'Submit changes for review' : 'Submit for approval'}</button></footer>
              </form>
            </section>
          </div>
        )}
        {couponEditorOpen && (
          <div className="seller-editor-backdrop">
            <section className="seller-editor seller-coupon-editor" role="dialog" aria-modal="true" aria-labelledby="seller-coupon-title">
              <header>
                <div><p className="eyebrow">Product offers</p><h2 id="seller-coupon-title">Create a coupon</h2></div>
                <button type="button" className="icon-button" disabled={saving} onClick={closeCouponEditor} aria-label="Close coupon form">×</button>
              </header>
              <form onSubmit={submitCoupon}>
                <label>Coupon code<input required minLength="3" maxLength="24" pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,23}" value={couponForm.code} onChange={(event) => setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })} placeholder="e.g. DHAAGA10" /></label>
                <div className="seller-form-row">
                  <label>Discount (%)<input required type="number" min="1" max="100" step="1" value={couponForm.discountPercent} onChange={(event) => setCouponForm({ ...couponForm, discountPercent: event.target.value })} /></label>
                  <label>Expiry (optional)<input type="datetime-local" value={couponForm.expiresAt} onChange={(event) => setCouponForm({ ...couponForm, expiresAt: event.target.value })} /></label>
                </div>
                <fieldset className="seller-coupon-products">
                  <legend>Products this coupon applies to</legend>
                  <p>Choose your products. A coupon can be used after its product is published.</p>
                  {couponProducts.length ? couponProducts.map((product) => (
                    <label key={product._id}>
                      <input
                        type="checkbox"
                        checked={couponForm.productIds.includes(product._id)}
                        onChange={(event) => setCouponForm((current) => ({
                          ...current,
                          productIds: event.target.checked
                            ? [...current.productIds, product._id]
                            : current.productIds.filter((productId) => productId !== product._id),
                        }))}
                      />
                      <span>{product.name}</span>
                    </label>
                  )) : <p>Add a product before creating a coupon.</p>}
                </fieldset>
                {error && <p className="form-error" role="alert">{error}</p>}
                <footer>
                  <button className="secondary-button" type="button" disabled={saving} onClick={closeCouponEditor}>Cancel</button>
                  <button className="primary-button" type="submit" disabled={saving || !couponProducts.length || !couponForm.productIds.length}>{saving ? 'Saving…' : 'Create coupon'}</button>
                </footer>
              </form>
            </section>
          </div>
        )}
        {paymentPurchase && createPortal(
          <div className="seller-editor-backdrop">
            <section className="seller-editor" role="dialog" aria-modal="true" aria-labelledby="seller-payment-title">
              <header>
                <div><p className="eyebrow">Supplier payment</p><h2 id="seller-payment-title">Pay {paymentPurchase.supplierName}</h2></div>
                <button type="button" className="icon-button" disabled={purchaseSaving} onClick={() => setPaymentPurchase(null)} aria-label="Close payment form">×</button>
              </header>
              <form onSubmit={recordSupplierPayment}>
                <p className="seller-muted">Remaining balance: {formatPrice(paymentPurchase.balanceDue, 'PKR')}</p>
                <label>Payment amount<input type="number" required min="0.01" max={paymentPurchase.balanceDue} step="0.01" value={supplierPayment.amount} onChange={(event) => setSupplierPayment({ ...supplierPayment, amount: event.target.value })} /></label>
                <label>Payment method<select value={supplierPayment.method} onChange={(event) => setSupplierPayment({ ...supplierPayment, method: event.target.value })}>
                  <option value="cash">Cash</option><option value="bank">Bank</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="other">Other</option>
                </select></label>
                <label>Payment reference<input maxLength="100" value={supplierPayment.reference} onChange={(event) => setSupplierPayment({ ...supplierPayment, reference: event.target.value })} /></label>
                {error && <p className="form-error" role="alert">{error}</p>}
                <footer>
                  <button className="secondary-button" type="button" disabled={purchaseSaving} onClick={() => setPaymentPurchase(null)}>Cancel</button>
                  <button className="primary-button" type="submit" disabled={purchaseSaving}>{purchaseSaving ? 'Saving…' : 'Save payment'}</button>
                </footer>
              </form>
            </section>
          </div>,
          document.body,
        )}
      </main>
    </StoreLayout>
  )
}

export default SellerDashboard
