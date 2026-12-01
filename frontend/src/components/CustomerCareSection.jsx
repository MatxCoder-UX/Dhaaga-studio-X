import { useEffect, useState } from 'react'
import { ArrowUpRight, AtSign, MessageCircle, Phone, Send } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { getWhatsAppUrl } from '../lib/contact'

const emptyComplaint = {
  name: '',
  email: '',
  phoneNumber: '',
  orderNumber: '',
  subject: '',
  message: '',
}

const CustomerCareSection = () => {
  const [settings, setSettings] = useState(null)
  const [settingsError, setSettingsError] = useState('')
  const [form, setForm] = useState(emptyComplaint)
  const [complaintOpen, setComplaintOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/settings/contact', { signal: controller.signal })
      .then(({ settings: contactSettings }) => setSettings(contactSettings))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setSettingsError(requestError.message)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
      if (!error && !notice) return undefined
      const timer = window.setTimeout(() => {
        setError('')
        setNotice('')
      }, 2000)
      return () => window.clearTimeout(timer)
  }, [error, notice])

  const whatsappUrl = getWhatsAppUrl(settings?.whatsappNumber || '')
  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const openComplaint = () => {
      const name = form.name.trim()
      if (name.length < 2) {
        setError('Enter your name before opening a complaint.')
        return
      }
      setForm((current) => ({ ...current, name }))
      setError('')
      setComplaintOpen(true)
  }

  const submitComplaint = async (event) => {
    event.preventDefault()
    if (!complaintOpen) {
      openComplaint()
      return
    }
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/complaints', {
        method: 'POST',
        body: form,
      })
      setNotice(result.message)
      setForm(emptyComplaint)
      setComplaintOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="customer-care-section" id="contact" aria-labelledby="customer-care-title">
      <div className="customer-care-info">
        <p className="customer-care-kicker">Dhaaga Studio · Customer care</p>
        <h2 id="customer-care-title">Get in <em>touch.</em></h2>
        <p className="customer-care-intro">Tell us what happened. Our team will review your message and get back to you by email.</p>
        <div className="customer-care-contact-list">
          {settings?.contactEmail && (
            <a href={`mailto:${settings.contactEmail}`}>
              <span><AtSign size={16} /></span><span><small>Email us</small><strong>{settings.contactEmail}</strong></span><ArrowUpRight size={14} />
            </a>
          )}
          {settings?.phoneNumber && (
            <a href={`tel:${settings.phoneNumber.replace(/[^\d+]/g, '')}`}>
              <span><Phone size={16} /></span><span><small>Call our team</small><strong>{settings.phoneNumber}</strong></span><ArrowUpRight size={14} />
            </a>
          )}
          {whatsappUrl && (
            <a href={whatsappUrl} target="_blank" rel="noreferrer">
              <span><MessageCircle size={16} /></span><span><small>WhatsApp</small><strong>Message customer care</strong></span><ArrowUpRight size={14} />
            </a>
          )}
          {!settingsError && settings && !settings.contactEmail && !settings.phoneNumber && !whatsappUrl && (
            <div className="customer-care-contact-fallback"><AtSign size={16} /><span>Use the form and our team will follow up by email.</span></div>
          )}
          {settingsError && <p className="customer-care-settings-error" role="status">Direct contact details are unavailable right now. The message form is ready to use.</p>}
        </div>
        <div className="customer-care-assurance"><span aria-hidden="true">✦</span> Your message is sent privately to our support team.</div>
      </div>

      <form className="customer-care-form" onSubmit={submitComplaint}>
        <div className="customer-care-form-heading">
          <div><p className="customer-care-kicker">Contact form</p><h3>{complaintOpen ? 'Tell us how we can help' : 'Start a complaint'}</h3></div>
          <span className="customer-care-form-icon"><MessageCircle size={18} /></span>
        </div>
        {!complaintOpen ? (
          <div className="customer-care-name-step">
            <label htmlFor="complaint-customer-name">Your name</label>
            <input id="complaint-customer-name" autoComplete="name" name="name" value={form.name} onChange={updateField} maxLength={100} minLength={2} placeholder="Your full name" />
            <button className="customer-care-submit" type="button" onClick={openComplaint}>
              <span>Open a complaint</span><ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <div className="customer-care-open-step">
              <span><small>Complaint for</small><strong>{form.name}</strong></span>
              <button type="button" onClick={() => setComplaintOpen(false)}>Change name</button>
            </div>
            <div className="customer-care-fields customer-care-expanded-fields" id="complaint-fields">
              <label>Email address<input autoFocus autoComplete="email" name="email" type="email" value={form.email} onChange={updateField} maxLength={254} placeholder="you@example.com" required /></label>
              <label><span>Phone number <small>(optional)</small></span><input autoComplete="tel" name="phoneNumber" type="tel" value={form.phoneNumber} onChange={updateField} maxLength={30} placeholder="+92 300 1234567" /></label>
              <label><span>Order number <small>(optional)</small></span><input name="orderNumber" value={form.orderNumber} onChange={updateField} maxLength={80} placeholder="e.g. DS-1048" /></label>
              <label className="customer-care-field-wide">Subject<input name="subject" value={form.subject} onChange={updateField} minLength={3} maxLength={140} placeholder="What is your complaint about?" required /></label>
              <label className="customer-care-field-wide">Your message<textarea name="message" value={form.message} onChange={updateField} minLength={10} maxLength={5000} rows={4} placeholder="Share the details so our team can help..." required /></label>
            </div>
            <button className="customer-care-submit" type="submit" disabled={submitting}>
              <span>{submitting ? 'Sending your message...' : 'Send message'}</span><Send size={15} aria-hidden="true" />
            </button>
            <p className="customer-care-form-note">We&apos;ll email a confirmation to the address you provide.</p>
          </>
        )}
        {error && <p className="customer-care-form-message error" role="alert">{error}</p>}
        {notice && <p className="customer-care-form-message success" role="status">{notice}</p>}
      </form>
    </section>
  )
}

export default CustomerCareSection
