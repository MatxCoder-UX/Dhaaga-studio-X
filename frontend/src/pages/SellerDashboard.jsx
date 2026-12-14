import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CircleDollarSign,
  ClipboardList,
  Eye,
  EyeOff,
  LoaderCircle,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Truck,
} from 'lucide-react'
import ImageCropUploader from '../components/ImageCropUploader'
import StoreLayout from '../components/StoreLayout'
import { apiRequest, formatPrice, getProductCategories, resolveMediaUrl } from '../lib/api'

const emptyProduct = {
  name: '',
  department: 'menswear',
  category: '',
  brand: '',
  description: '',
  features: '',
  uses: '',
  material: '',
  careInstructions: '',
  sizes: '',
  imageUrl: '',
  price: '',
  compareAtPrice: '',
  stock: '',
}

const itemStatusTransitions = {
  pending: 'confirmed',
  confirmed: 'shipped',
  shipped: 'delivered',
  delivered: '',
}

const SellerDashboard = () => {
  const [dashboard, setDashboard] = useState(null)
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [workingKey, setWorkingKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(emptyProduct)

  const loadDashboard = useCallback(async () => {
    const data = await apiRequest('/products/seller/dashboard', { auth: true })
    setDashboard(data)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest('/products/seller/dashboard', { auth: true }),
      getProductCategories(),
    ])
      .then(([data, catalog]) => {
        if (!active) return
        setDashboard(data)
        setDepartments(catalog)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const currentDepartment = useMemo(
    () => departments.find(({ slug }) => slug === form.department),
    [departments, form.department],
  )

  const openEditor = (product = null) => {
    setEditingProduct(product)
    setForm(product ? {
      name: product.name || '',
      department: product.department || 'menswear',
      category: product.category || '',
      brand: product.brand || '',
      description: product.description || '',
      features: (product.features || []).join('\n'),
      uses: (product.uses || []).join('\n'),
      material: product.material || '',
      careInstructions: product.careInstructions || '',
      sizes: (product.sizes || []).join('\n'),
      imageUrl: product.imageUrl || '',
      price: String(product.price ?? ''),
      compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
      stock: String(product.stock ?? ''),
    } : {
      ...emptyProduct,
      department: departments[0]?.slug || 'menswear',
      category: departments[0]?.subcategories?.[0]?.name || '',
    })
    setError('')
    setNotice('')
    setEditorOpen(true)
  }

  const closeEditor = () => {
    if (saving) return
    setEditorOpen(false)
    setEditingProduct(null)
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
        body: form,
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
              <p>New listings publish immediately. Dhaaga retains a <strong>5% commission</strong>; payouts are recorded manually by the store after payment and delivery are confirmed.</p>
            </div>

            <section className="seller-content-section">
              <div className="seller-section-heading">
                <div><p className="eyebrow">Your catalog</p><h2>Products</h2></div>
                <span>{dashboard.products.length} shown</span>
              </div>
              {dashboard.products.length ? (
                <div className="seller-product-grid">
                  {dashboard.products.map((product) => (
                    <article className="seller-product-card" key={product._id}>
                      <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                      <div className="seller-product-copy">
                        <div className="seller-product-title">
                          <h3>{product.name}</h3>
                          <span className={product.isActive ? 'seller-status is-live' : 'seller-status'}>{product.isActive ? 'Published' : 'Unpublished'}</span>
                        </div>
                        <p>{product.category} · Stock: {product.stock}</p>
                        <strong>{formatPrice(product.price, 'PKR')}</strong>
                        <div className="seller-product-actions">
                          <button type="button" className="secondary-button" onClick={() => openEditor(product)}><Pencil size={14} /> Edit</button>
                          <button type="button" className="secondary-button" disabled={workingKey === `product-${product._id}`} onClick={() => changeVisibility(product)}>
                            {product.isActive ? <EyeOff size={14} /> : <Eye size={14} />}
                            {product.isActive ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="seller-empty"><Package size={22} /><h3>Your catalog starts here</h3><p>Add your first product and it will be published to the storefront right away.</p></div>
              )}
              {dashboard.productCount > dashboard.products.length && <p className="seller-list-limit">Showing the latest {dashboard.products.length} of {dashboard.productCount} products.</p>}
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
                <label>Description<textarea required maxLength="3000" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
                <ImageCropUploader
                  value={form.imageUrl}
                  onChange={(imageUrl) => setForm((current) => ({ ...current, imageUrl }))}
                  uploadPath="/products/seller/image"
                  label="Product image"
                  required
                />
                <div className="seller-form-row">
                  <label>Sizes, one per line<input value={form.sizes} onChange={(event) => setForm({ ...form, sizes: event.target.value })} placeholder="S, M, L, XL" /></label>
                  <label>Material<input maxLength="250" value={form.material} onChange={(event) => setForm({ ...form, material: event.target.value })} /></label>
                </div>
                <label>Features, one per line<textarea rows="3" value={form.features} onChange={(event) => setForm({ ...form, features: event.target.value })} /></label>
                <label>Care instructions<input maxLength="500" value={form.careInstructions} onChange={(event) => setForm({ ...form, careInstructions: event.target.value })} /></label>
                {error && <p className="form-error" role="alert">{error}</p>}
                <p className="seller-editor-note"><AlertTriangle size={15} /> New products publish immediately. Make sure your price, stock, and description are accurate.</p>
                <footer><button className="secondary-button" type="button" disabled={saving} onClick={closeEditor}>Cancel</button><button className="primary-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle className="spin" size={15} /> Saving…</> : editingProduct ? 'Save changes' : 'Publish product'}</button></footer>
              </form>
            </section>
          </div>
        )}
      </main>
    </StoreLayout>
  )
}

export default SellerDashboard
