import { useState } from 'react'
import { Check, PackageCheck } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import FeedbackMessage from '../components/FeedbackMessage'
import { apiRequest } from '../lib/api'

const actionDetails = {
  confirmed: {
    title: 'Confirm this order?',
    button: 'Confirm order',
  },
  shipped: {
    title: 'Mark this order as shipped?',
    button: 'Mark as shipped',
  },
  delivered: {
    title: 'Mark this order as delivered?',
    button: 'Mark as delivered',
  },
}

const OrderEmailAction = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const action = searchParams.get('action') || ''
  const details = actionDetails[action]
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [result, setResult] = useState('')
  const [successNotice, setSuccessNotice] = useState('')
  const [error, setError] = useState('')

  const applyAction = async () => {
    setIsSubmitting(true)
    setError('')
    try {
      const data = await apiRequest('/orders/email-action', {
        method: 'POST',
        body: { token },
      })
      setResult(data.message)
      setSuccessNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <StoreLayout>
      <main className="order-invoice-page">
        <article className="order-action-invoice">
          <header className="order-invoice-header">
            <div className="order-invoice-brand">
              <span className="order-action-brand-mark">DS</span>
              <span><strong>DHAAGA</strong><small>STUDIO · EVERYDAY STYLE</small></span>
            </div>
            <div className="order-invoice-heading">
              <strong>ORDER UPDATE</strong>
              <small>SECURE ADMIN ACTION</small>
            </div>
            <span className="order-invoice-stripe order-invoice-stripe-one" aria-hidden="true" />
            <span className="order-invoice-stripe order-invoice-stripe-two" aria-hidden="true" />
          </header>
          <div className="order-action-body">
            <div className={`order-action-seal${result ? ' is-complete' : ''}`}>
              {result ? <Check size={28} /> : <PackageCheck size={28} />}
            </div>
            <p className="eyebrow">{result ? 'UPDATE COMPLETE' : 'SECURE ORDER UPDATE'}</p>
            <h1>{result ? 'Order updated.' : details?.title || 'This action link is not valid.'}</h1>
            <p className="confirmation-copy">
              {result
                ? result
                : details
                  ? 'Confirm below to update the order status and send the matching customer email. Opening this link alone will not change the order.'
                  : 'Please open the latest order action link from the administrator email.'}
            </p>
            {successNotice && <FeedbackMessage message={successNotice} onDismiss={() => setSuccessNotice('')} variant="success" />}
            {error && <FeedbackMessage message={error} onDismiss={() => setError('')} />}
            {!result && details && token && (
              <button type="button" className="primary-button" disabled={isSubmitting} onClick={applyAction}>
                {isSubmitting ? 'Updating order…' : details.button}
              </button>
            )}
            <Link className="order-invoice-detail-link order-action-dashboard-link" to="/admin">Open admin dashboard</Link>
          </div>
          <footer className="order-invoice-footer">
            <strong>THANK YOU FOR TAKING CARE OF EVERY ORDER</strong>
            <span>Dhaaga Studio · Secure order management</span>
          </footer>
        </article>
      </main>
    </StoreLayout>
  )
}

export default OrderEmailAction
