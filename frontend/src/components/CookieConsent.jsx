import { useEffect, useRef, useState } from 'react'
import { Cookie, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../lib/api'

const POLICY_VERSION = '2026-12-08'
const CONSENT_KEY = 'dhaaga-cookie-consent'
const VISITOR_KEY = 'dhaaga-cookie-visitor'
const VISITOR_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const CHOICES = ['accepted', 'denied']

const hasCurrentPreference = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null')
    const visitorId = localStorage.getItem(VISITOR_KEY)
    return Boolean(
      saved
      && saved.policyVersion === POLICY_VERSION
      && CHOICES.includes(saved.choice)
      && VISITOR_ID_PATTERN.test(visitorId || ''),
    )
  } catch (error) {
    console.error('Unable to read the saved cookie preference:', error)
    return false
  }
}

const createVisitorId = () => {
  const bytes = new Uint8Array(16)
  window.crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const getVisitorId = () => {
  const saved = localStorage.getItem(VISITOR_KEY)
  if (saved && VISITOR_ID_PATTERN.test(saved)) return saved
  const visitorId = createVisitorId()
  localStorage.setItem(VISITOR_KEY, visitorId)
  return visitorId
}

const CookieConsent = () => {
  const [visible, setVisible] = useState(() => !hasCurrentPreference())
  const [isExiting, setIsExiting] = useState(false)
  const [savingChoice, setSavingChoice] = useState('')
  const [error, setError] = useState('')
  const exitTimer = useRef(null)
  const bannerRef = useRef(null)

  useEffect(() => {
    const openSettings = () => {
      if (exitTimer.current) window.clearTimeout(exitTimer.current)
      exitTimer.current = null
      setIsExiting(false)
      setError('')
      setVisible(true)
    }
    window.addEventListener('dhaaga:open-cookie-settings', openSettings)
    return () => {
      window.removeEventListener('dhaaga:open-cookie-settings', openSettings)
      if (exitTimer.current) window.clearTimeout(exitTimer.current)
    }
  }, [])

  useEffect(() => {
    const banner = bannerRef.current
    const root = document.documentElement
    if (!visible || !banner) {
      root.classList.remove('cookie-consent-visible')
      root.style.removeProperty('--cookie-consent-agent-bottom')
      return undefined
    }

    const updateAgentPosition = () => {
      const bannerTop = banner.getBoundingClientRect().top
      const bottom = Math.ceil(window.innerHeight - bannerTop + 12)
      root.style.setProperty('--cookie-consent-agent-bottom', `${bottom}px`)
    }
    const observer = new ResizeObserver(updateAgentPosition)
    observer.observe(banner)
    window.addEventListener('resize', updateAgentPosition)
    root.classList.add('cookie-consent-visible')
    updateAgentPosition()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateAgentPosition)
      root.classList.remove('cookie-consent-visible')
      root.style.removeProperty('--cookie-consent-agent-bottom')
    }
  }, [visible])

  const dismissBanner = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(false)
      return
    }
    setIsExiting(true)
    exitTimer.current = window.setTimeout(() => {
      setVisible(false)
      setIsExiting(false)
      exitTimer.current = null
    }, 460)
  }

  const saveChoice = async (choice) => {
    setSavingChoice(choice)
    setError('')
    try {
      const visitorId = getVisitorId()
      await apiRequest('/cookie-consent', {
        method: 'POST',
        body: { visitorId, choice, policyVersion: POLICY_VERSION },
      })
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, policyVersion: POLICY_VERSION }))
      dismissBanner()
    } catch (requestError) {
      console.error('Unable to save the cookie preference:', requestError)
      setError(requestError.status === 409
        ? requestError.message
        : 'We couldn’t save your choice. Please try again.')
    } finally {
      setSavingChoice('')
    }
  }

  if (!visible) return null

  return (
    <section
      ref={bannerRef}
      className={`cookie-consent-banner${isExiting ? ' is-exiting' : ''}`}
      aria-label="Cookie preferences"
    >
      <div className="cookie-consent-icon" aria-hidden="true"><Cookie size={22} /></div>
      <div className="cookie-consent-copy">
        <p className="eyebrow">Your privacy, your choice</p>
        <h2>Choose your cookie settings</h2>
        <p>
          Essential browser storage keeps your cart and sign-in working. Optional analytics and advertising
          cookies are not currently enabled. Your choice is saved so this notice won’t return.
        </p>
        <Link to="/terms#cookies">Read our cookie information</Link>
        {error && <p className="cookie-consent-error" role="alert">{error}</p>}
      </div>
      <div className="cookie-consent-actions">
        <button
          className="cookie-consent-accept"
          type="button"
          disabled={Boolean(savingChoice) || isExiting}
          onClick={() => saveChoice('accepted')}
        >
          <ShieldCheck size={16} />
          {savingChoice === 'accepted' ? 'Saving…' : 'Accept all'}
        </button>
        <button
          className="cookie-consent-deny"
          type="button"
          disabled={Boolean(savingChoice) || isExiting}
          onClick={() => saveChoice('denied')}
        >
          {savingChoice === 'denied' ? 'Saving…' : 'Deny optional'}
        </button>
      </div>
    </section>
  )
}

export default CookieConsent
