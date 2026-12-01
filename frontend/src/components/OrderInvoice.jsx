import BrandLogo from './BrandLogo'
import { formatPrice } from '../lib/api'

const formatOrderDate = (value) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(date)
    : 'Date unavailable'
}

const getPaymentMethodLabel = (method) => {
  if (method === 'safepay') return 'Safepay card'
  return (method || 'cash_on_delivery').replaceAll('_', ' ')
}

const OrderInvoice = ({
  order,
  eyebrow = 'ORDER RECEIPT',
  heading = 'Thank you for your order.',
  description = 'Your order details and delivery information are below.',
  children,
}) => (
  <article className="order-invoice">
    <header className="order-invoice-header">
      <div className="order-invoice-brand">
        <BrandLogo compact />
        <span><strong>DHAAGA</strong><small>STUDIO · EVERYDAY STYLE</small></span>
      </div>
      <div className="order-invoice-heading">
        <strong>INVOICE</strong>
        <small>NO. {order.orderNumber}</small>
      </div>
      <span className="order-invoice-stripe order-invoice-stripe-one" aria-hidden="true" />
      <span className="order-invoice-stripe order-invoice-stripe-two" aria-hidden="true" />
    </header>

    <div className="order-invoice-body">
      <section className="order-invoice-message">
        <span className="order-invoice-stamp" aria-hidden="true">DS</span>
        <div className="order-invoice-message-copy">
          <p>{eyebrow}</p>
          <h2>{heading}</h2>
          <span>{description}</span>
        </div>
        <div className="order-invoice-status">
          <small>ORDER STATUS</small>
          <span className={`status-pill status-${order.status}`}>{order.status}</span>
        </div>
      </section>

      <section className="order-invoice-parties">
        <div>
          <small>INVOICE TO</small>
          <strong>{order.shippingAddress.fullName}</strong>
          <span>{order.shippingAddress.address}</span>
          <span>{order.shippingAddress.city} {order.shippingAddress.postalCode}</span>
          <span>Phone · {order.shippingAddress.phone}</span>
        </div>
        <div>
          <small>INVOICE FROM</small>
          <strong>Dhaaga Studio</strong>
          <span>Fashion and everyday essentials</span>
          <span>Thoughtfully selected for life in Pakistan.</span>
          <span>Order date · {formatOrderDate(order.createdAt)}</span>
        </div>
      </section>

      <div className="order-invoice-table-wrap">
        <table className="order-invoice-table">
          <thead>
            <tr><th>DESCRIPTION</th><th>QTY</th><th>PRICE</th><th>AMOUNT</th></tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={`${item.product?._id || item.product || index}-${item.color?.name || ''}-${item.size || ''}`}>
                <td>
                  <strong>{item.name}</strong>
                  {(item.color?.name || item.size) && (
                    <small>{[item.color?.name && `Color: ${item.color.name}`, item.size && `Size: ${item.size}`].filter(Boolean).join(' · ')}</small>
                  )}
                </td>
                <td>{item.quantity}</td>
                <td>{formatPrice(item.price, order.currency || 'PKR')}</td>
                <td>{formatPrice(item.price * item.quantity, order.currency || 'PKR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="order-invoice-lower">
        <div className="order-invoice-payment">
          <small>PAYMENT DETAILS</small>
          <div><span>Method</span><strong>{getPaymentMethodLabel(order.paymentMethod)}</strong></div>
          <div><span>Payment status</span><strong className={`payment-status-pill payment-status-${order.paymentStatus || 'unpaid'}`}>{order.paymentStatus || 'unpaid'}</strong></div>
          {order.paymentReference && <div><span>Reference</span><strong className="order-invoice-reference">{order.paymentReference}</strong></div>}
        </div>
        <div className="order-invoice-totals">
          <small>ORDER TOTAL</small>
          <div><span>Subtotal</span><strong>{formatPrice(order.subtotal, order.currency || 'PKR')}</strong></div>
          {order.couponCode && <div className="order-invoice-discount"><span>Discount · {order.couponCode}</span><strong>-{formatPrice(order.couponDiscount, order.currency || 'PKR')}</strong></div>}
          <div><span>Delivery</span><strong>{order.shippingFee ? formatPrice(order.shippingFee, order.currency || 'PKR') : 'Free'}</strong></div>
          <div className="order-invoice-grand-total"><span>TOTAL</span><strong>{formatPrice(order.total, order.currency || 'PKR')}</strong></div>
        </div>
      </section>

      {children && <div className="order-invoice-extras">{children}</div>}

      <footer className="order-invoice-footer">
        <strong>THANK YOU FOR CHOOSING DHAAGA STUDIO</strong>
        <span>Please keep this invoice for your records.</span>
      </footer>
    </div>
  </article>
)

export default OrderInvoice
