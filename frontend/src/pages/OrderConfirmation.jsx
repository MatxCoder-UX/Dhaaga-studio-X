import { useEffect, useState } from 'react'
import { Mail, PackageCheck } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import OrderInvoice from '../components/OrderInvoice'
import FeedbackMessage from '../components/FeedbackMessage'
import StoreLayout from '../components/StoreLayout'
import { apiRequest } from '../lib/api'

const OrderConfirmation = () => {
  const { orderNumber } = useParams()
  const location = useLocation()
  const [order, setOrder] = useState(location.state?.order || null)
  const [emailNotifications, setEmailNotifications] = useState(location.state?.emailNotifications)
  const [error, setError] = useState('')
  const [paymentState, setPaymentState] = useState('')
  const searchParams = new URLSearchParams(location.search)
  const safepayTracker = searchParams.get('tracker')
  const paymentCancelled = searchParams.get('payment') === 'cancelled'
  const hasInitialOrder = Boolean(location.state?.order)

  useEffect(() => {
    if (hasInitialOrder && !safepayTracker) return undefined
    let active = true
    let timeoutId
    let attempts = 0
    const fetchOrder = async () => {
      try {
        const data = safepayTracker
          ? await apiRequest(`/payments/safepay/verify?tracker=${encodeURIComponent(safepayTracker)}`, { auth: true })
          : await apiRequest('/orders/mine', { auth: true })
            .then((orders) => ({
              order: orders.find((item) => item.orderNumber === orderNumber) || null,
            }))
        if (!active) return
        setOrder(data.order)
        if (data.emailNotifications) setEmailNotifications(data.emailNotifications)
        if (data.paymentState) setPaymentState(data.paymentState)
        if (safepayTracker && data.order?.paymentStatus === 'pending' && attempts < 5) {
          attempts += 1
          timeoutId = window.setTimeout(fetchOrder, 2000)
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      }
    }
    fetchOrder()
    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [hasInitialOrder, orderNumber, safepayTracker])

  const safepayOrder = order?.paymentMethod === 'safepay' || Boolean(safepayTracker)
  const latePaidCancelledOrder = safepayOrder && order?.paymentStatus === 'paid' && order?.status === 'cancelled'
  const paymentFailed = safepayOrder
    && order?.paymentStatus !== 'paid'
    && (paymentCancelled || order?.paymentStatus === 'failed')
  const paymentPending = safepayOrder && !paymentFailed && order?.paymentStatus !== 'paid'
  const paymentTitle = paymentPending
    ? 'Checking your payment.'
    : paymentFailed
      ? 'Payment was not completed.'
      : latePaidCancelledOrder
        ? 'Payment received; contact the store.'
        : 'Your order is in good hands.'

  return (
    <StoreLayout>
      <main className="order-invoice-page">
        {order ? (
          <>
            <OrderInvoice
              order={order}
              eyebrow={paymentPending ? 'PAYMENT STATUS' : paymentFailed ? 'PAYMENT NOT COMPLETED' : 'ORDER RECEIVED'}
              heading={paymentTitle}
              description={paymentPending
                ? 'Safepay is confirming your card payment. This invoice will update when the latest status arrives.'
                : paymentFailed
                  ? 'No successful payment was confirmed. You can return to checkout and try again.'
                  : latePaidCancelledOrder
                    ? 'This payment arrived after the order expired. Please contact the store before placing another order.'
                    : 'We’ve received your order. Delivery is estimated in 3–4 working days after confirmation.'}
            >
              {paymentState && <p className="order-invoice-notice">Gateway status · {paymentState.replace(/_/g, ' ').toLowerCase()}</p>}
              {emailNotifications && (
                <FeedbackMessage
                  message={`${emailNotifications.customerSent}:${emailNotifications.customerRecipient || ''}:${emailNotifications.customerError || ''}`}
                  onDismiss={() => setEmailNotifications(null)}
                  variant={emailNotifications.customerSent ? 'success' : 'error'}
                  className={`confirmation-email-notice ${emailNotifications.customerSent ? 'is-sent' : 'is-warning'}`}
                >
                  <span className="confirmation-email-notice-icon" aria-hidden="true"><Mail size={19} /></span>
                  <div>
                    <strong>{emailNotifications.customerSent ? 'Order email update' : 'Email not sent'}</strong>
                    <p>{emailNotifications.customerSent
                      ? `We submitted your order details to ${emailNotifications.customerRecipient || 'your account email'}. Check your Inbox; if it is missing, check Spam/Junk and mark it “Not spam”.`
                      : `Your order is saved, but its email could not be sent. ${emailNotifications.customerError || 'Please contact the store.'}`}</p>
                  </div>
                </FeedbackMessage>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
            </OrderInvoice>
            <div className="order-invoice-actions">
              <Link className="primary-button" to="/">Continue shopping</Link>
              <Link className="secondary-button" to="/orders"><PackageCheck size={16} /> View my orders</Link>
            </div>
          </>
        ) : (
          <section className="order-invoice-empty" role={error ? 'alert' : 'status'}>
            <p className="eyebrow">{error ? 'ORDER LOOKUP' : 'PREPARING YOUR INVOICE'}</p>
            <h1>{error ? 'We could not load this order.' : 'Preparing your order invoice.'}</h1>
            {error && <p>{error}</p>}
            {error && <Link className="secondary-button" to="/orders">View my orders</Link>}
          </section>
        )}
      </main>
    </StoreLayout>
  )
}

export default OrderConfirmation
