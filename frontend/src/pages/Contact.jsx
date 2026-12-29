import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, AtSign, Camera, MessageCircle, Phone, ShoppingBag, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import SeoMetadata from '../components/SeoMetadata'
import AppLoader from '../components/AppLoader'
import { getPublicContactSettings } from '../lib/api'
import { getWhatsAppUrl } from '../lib/contact'

const emptySettings = {
  contactEmail: '',
  phoneNumber: '',
  whatsappNumber: '',
  tiktokUrl: '',
  instagramUrl: '',
}

const Contact = () => {
  const [settings, setSettings] = useState(emptySettings)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPublicContactSettings()
      .then(({ settings: contactSettings }) => {
        if (active) setSettings({ ...emptySettings, ...contactSettings })
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [])

  const whatsappLink = getWhatsAppUrl(settings.whatsappNumber)
  const contactMethods = [
    settings.contactEmail && {
      label: 'Email',
      value: settings.contactEmail,
      detail: 'Send us a note and our team will be glad to help.',
      href: `mailto:${settings.contactEmail}`,
      icon: AtSign,
    },
    settings.phoneNumber && {
      label: 'Phone',
      value: settings.phoneNumber,
      detail: 'Call us for help with products or an existing order.',
      href: `tel:${settings.phoneNumber.replace(/[^\d+]/g, '')}`,
      icon: Phone,
    },
    settings.whatsappNumber && {
      label: 'WhatsApp',
      value: settings.whatsappNumber,
      detail: 'Message our team directly on WhatsApp.',
      href: whatsappLink,
      icon: MessageCircle,
    },
    settings.tiktokUrl && {
      label: 'TikTok',
      value: 'Visit our TikTok profile',
      detail: 'Follow along for new drops, outfit ideas and everyday inspiration.',
      href: settings.tiktokUrl,
      icon: Smartphone,
      external: true,
    },
    settings.instagramUrl && {
      label: 'Instagram',
      value: 'Visit our Instagram profile',
      detail: 'Discover the latest from the Dhaaga Studio community.',
      href: settings.instagramUrl,
      icon: Camera,
      external: true,
    },
  ].filter(Boolean)

  return (
    <StoreLayout>
      <SeoMetadata
        title="Contact Dhaaga Studio | Customer Support in Pakistan"
        description="Contact Dhaaga Studio for help with clothing, product details, delivery, returns and orders in Pakistan."
        keywords="Dhaaga Studio contact, customer support Pakistan, clothing help, order support Pakistan, delivery support"
      />
      {isLoading && <AppLoader label="Loading contact details" />}
      <main className="contact-page">
        <section className="contact-hero">
          <div className="contact-hero-copy">
            <p className="eyebrow">Dhaaga Studio · Customer care</p>
            <h1>Good style starts with <em>a conversation.</em></h1>
            <p>From choosing the right fit to a question about your order, we&apos;re here to make every step feel easy.</p>
            <div className="contact-hero-points">
              <span><i /> Thoughtful, personal assistance</span>
              <span><i /> Here for products and orders</span>
            </div>
          </div>
          <div className="contact-hero-visual" aria-hidden="true">
            <img src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1400&q=90" alt="" />
            <div className="contact-visual-overlay" />
            <div className="contact-visual-caption"><small>DHAAGA STUDIO / CUSTOMER CARE</small><span>Here to help you find your fit.</span></div>
          </div>
        </section>

        <section className="contact-details-section">
          <div className="contact-section-heading">
            <div><p className="eyebrow">Get in touch</p><h2>Choose how you&apos;d like to connect.</h2></div>
            <p>Reach us through the channel that works best for you. We&apos;ll make sure your question finds the right person.</p>
          </div>
          {error && <p className="contact-error" role="alert">{error}</p>}
          {!isLoading && !error && contactMethods.length === 0 && (
            <div className="contact-empty">
              <span className="contact-empty-icon"><AtSign size={22} /></span>
              <div><h3>Our contact details are being updated.</h3><p>Please check back soon for ways to reach the Dhaaga Studio team.</p></div>
            </div>
          )}
          {!isLoading && !error && contactMethods.length > 0 && (
            <div className="contact-options" aria-label="Contact options">
              {contactMethods.map(({ label, value, detail, href, icon: Icon, external }, index) => (
                <a
                  className="contact-option"
                  href={href}
                  key={label}
                  style={{ '--contact-delay': `${index * 90}ms` }}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noreferrer' : undefined}
                >
                  <span className="contact-option-icon"><span className="contact-option-orbit" aria-hidden="true" /><Icon size={24} /></span>
                  <span className="contact-option-copy">
                    <small><span>0{index + 1}</span> · {label}</small>
                    <strong>{value}</strong>
                    <em>{detail}</em>
                  </span>
                  <span className="contact-option-side"><span>{label}</span><ArrowUpRight size={16} /></span>
                </a>
              ))}
            </div>
          )}
          <div className="contact-order-note">
            <span className="contact-order-icon"><ShoppingBag size={18} /></span>
            <div><strong>Need an update on an order?</strong><p>Visit your account to review your order details and status.</p></div>
            <Link to="/orders">View my orders <ArrowRight size={15} /></Link>
          </div>
        </section>
      </main>
    </StoreLayout>
  )
}

export default Contact
