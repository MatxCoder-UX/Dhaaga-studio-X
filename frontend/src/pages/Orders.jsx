import { useEffect, useState } from 'react'
import { ArrowUpRight, PackageCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import OrderInvoice from '../components/OrderInvoice'
import StoreLayout from '../components/StoreLayout'
import { apiRequest } from '../lib/api'

const Orders = () => {
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/orders/mine', { auth: true, signal: controller.signal })
      .then(setOrders)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <StoreLayout>
      <main className="orders-page">
        <p className="eyebrow">Your Atelier account</p>
        <h1>Your orders</h1>
        {error && <p className="form-error" role="alert">{error}</p>}
        {isLoading && <div className="form-loading">Loading your orders…</div>}
        {!isLoading && !error && orders.length === 0 && (
          <div className="empty-state"><PackageCheck size={26} /><h2>Your next favorite is out there.</h2><p>You haven&apos;t placed an order yet.</p><Link className="primary-button" to="/">Explore the collection</Link></div>
        )}
        {!isLoading && orders.length > 0 && (
          <div className="orders-list">
            {orders.map((order) => (
              <OrderInvoice
                order={order}
                eyebrow="YOUR ORDER RECORD"
                heading={`Order ${order.status}.`}
                description="Your receipt and delivery details are ready to review."
                key={order._id}
              >
                {order.status === 'delivered' && (
                  <div className="order-invoice-review-links">
                    {order.items.map((item, index) => (
                      <Link
                        key={`${order._id}-${item.product}-${index}`}
                        to={`/products/${encodeURIComponent(String(item.product))}?order=${encodeURIComponent(order._id)}#reviews`}
                      >
                        Review {item.name} <ArrowUpRight size={13} />
                      </Link>
                    ))}
                  </div>
                )}
                <Link className="order-invoice-detail-link" to={`/order-confirmation/${order.orderNumber}`}>
                  View order details <ArrowUpRight size={15} />
                </Link>
              </OrderInvoice>
            ))}
          </div>
        )}
      </main>
    </StoreLayout>
  )
}

export default Orders
