import { memo, useEffect, useState } from 'react'
import { ArrowUpRight, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getProductCategories, getPublicContactSettings } from '../lib/api'
import { getWhatsAppUrl } from '../lib/contact'
import BrandLogo from './BrandLogo'

const currentYear = new Date().getFullYear()

const SiteFooter = () => {
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [whatsappUnavailable, setWhatsappUnavailable] = useState(false)
  const [departments, setDepartments] = useState([])
  const whatsappUrl = getWhatsAppUrl(whatsappNumber)

  useEffect(() => {
    let active = true
    getPublicContactSettings()
      .then(({ settings }) => {
        if (active) setWhatsappNumber(settings.whatsappNumber || '')
      })
      .catch(() => {
        if (active) setWhatsappUnavailable(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    getProductCategories()
      .then((items) => {
        if (active) setDepartments(items)
      })
      .catch((requestError) => {
        if (active) console.error('Unable to load footer departments:', requestError)
      })
    return () => { active = false }
  }, [])

  return (
    <footer className="site-footer">
      <div className="footer-art" aria-hidden="true">
        <svg viewBox="0 0 1440 190" preserveAspectRatio="none">
          <path
            className="footer-art-hills"
            d="M0 116C92 116 93 86 175 91c78 5 88 43 171 33 75-10 91-67 174-61 88 6 91 56 185 54 74-2 96-45 169-34 75 11 88 49 174 38 81-10 98-56 180-47 82 8 99 42 212 30v86H0Z"
          />
          <path
            className="footer-art-thread"
            d="M0 116C92 116 93 86 175 91c78 5 88 43 171 33 75-10 91-67 174-61 88 6 91 56 185 54 74-2 96-45 169-34 75 11 88 49 174 38 81-10 98-56 180-47 82 8 99 42 212 30"
          />
          <g className="footer-art-sparkles" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M244 44v18m-9-9h18M1056 34v21m-10-10h20M1322 75v14m-7-7h14" />
            <circle cx="96" cy="72" r="4" />
            <circle cx="712" cy="32" r="4" />
            <circle cx="1195" cy="48" r="5" />
          </g>
        </svg>
      </div>
      <div className="footer-main">
        <div className="footer-brand">
          <Link className="brand-logo-link footer-wordmark" to="/"><BrandLogo /></Link>
          <p>Fashion, home and everyday finds, thoughtfully selected for life in Pakistan.</p>
          <Link className="footer-brand-cta" to="/#shop">Discover the collection <ArrowUpRight size={15} /></Link>
        </div>
        <nav className="footer-links" aria-label="Explore">
          <span className="footer-label">Explore</span>
          <Link to="/">Shop all</Link>
          <Link to="/contact">Customer care</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/guides">Style & Home Guides</Link>
          <Link to="/terms">Terms & Conditions</Link>
          <Link to="/orders">Your orders</Link>
          <button
            className="footer-cookie-settings"
            type="button"
            onClick={() => window.dispatchEvent(new Event('dhaaga:open-cookie-settings'))}
          >
            Cookie settings
          </button>
        </nav>
        <nav className="footer-departments" aria-label="Shop all departments">
          <span className="footer-label">All departments</span>
          <div className="footer-department-grid">
            {departments.map((department) => (
              <Link className="footer-department-link" to={`/departments/${department.slug}`} key={department.slug}>
                <span>{department.name}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </nav>
        <div className="footer-contact">
          <span className="footer-label">Here to help</span>
          <p>Questions about your order or our collections? We&apos;re happy to help.</p>
          <Link className="footer-contact-action" to="/contact">Contact our team <ArrowUpRight size={16} /></Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {currentYear} Dhaaga Studio</span>
        <span>Thoughtfully selected for life in Pakistan.</span>
      </div>
      {whatsappUrl && (
        <a
          className="whatsapp-float"
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat with us on WhatsApp"
          title="Chat with us on WhatsApp"
        >
          <MessageCircle size={25} aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      )}
      {!whatsappUrl && whatsappUnavailable && (
        <span className="whatsapp-unavailable" role="status">WhatsApp chat is temporarily unavailable.</span>
      )}
    </footer>
  )
}

export default memo(SiteFooter)
