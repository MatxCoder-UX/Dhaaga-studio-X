import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Mic,
  Send,
  ShoppingBag,
  Sparkles,
  Sunrise,
  Volume2,
  X,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import useAuth from '../context/useAuth'
import { useCart } from '../context/useCart'
import { apiRequest, formatPrice, resolveMediaUrl } from '../lib/api'

const speechLanguages = [
  { value: 'auto', label: 'Auto (browser)' },
  { value: 'en-US', label: 'English' },
  { value: 'ur-PK', label: 'Urdu' },
  { value: 'pa-IN', label: 'Punjabi' },
  { value: 'sd-PK', label: 'Sindhi' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'ar-SA', label: 'Arabic' },
  { value: 'bn-BD', label: 'Bengali' },
  { value: 'tr-TR', label: 'Turkish' },
  { value: 'fr-FR', label: 'French' },
  { value: 'zh-CN', label: 'Chinese' },
  { value: 'es-ES', label: 'Spanish' },
]

const adminSections = {
  overview: 'overview',
  products: 'products',
  'seller-requests': 'sellerRequests',
  orders: 'orders',
  sales: 'sales',
  'daily-sales': 'sales',
  users: 'customers',
  coupons: 'coupons',
  complaints: 'complaints',
  purchases: 'suppliers',
  settings: 'contact',
}

const readCurrentProductSlug = (pathname) => (
  pathname.match(/^\/products\/([^/]+)$/)?.[1] || ''
)

const AlphaMatxAgent = () => {
  const { user } = useAuth()
  return <AlphaMatxAgentPanel key={`${user?._id || 'guest'}-${user?.role || ''}-${user?.accountType || ''}`} user={user} />
}

const AlphaMatxAgentPanel = ({ user }) => {
  const { addToCart } = useCart()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [speechLanguage, setSpeechLanguage] = useState('auto')
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [voiceMessage, setVoiceMessage] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const speechRecognitionRef = useRef(null)
  const isAdmin = user?.role === 'admin'
  const isSeller = user?.role === 'user' && user?.accountType === 'seller'
  const audience = isAdmin ? 'Administrator' : isSeller ? 'Seller' : 'Shopping assistant'

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, busy, open])

  useEffect(() => () => {
    speechRecognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
  }, [])

  const speak = (text) => {
    if (!isAdmin || !voiceEnabled || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    if (speechLanguage !== 'auto') utterance.lang = speechLanguage
    window.speechSynthesis.speak(utterance)
  }

  const executeAction = async (action, products = []) => {
    if (!action || action.type === 'none') return
    if (action.type === 'search_products') {
      if (products[0]?.slug) navigate(`/products/${encodeURIComponent(products[0].slug)}`)
      return
    }
    if (action.type === 'navigate_admin' && isAdmin) {
      const section = adminSections[action.section]
      if (section) navigate(`/admin?section=${encodeURIComponent(section)}`)
      return
    }
    if (action.type === 'coupon_draft' && isAdmin) {
      const data = await apiRequest('/coupons/admin', {
        method: 'POST',
        auth: true,
        body: {
          code: action.code,
          discountPercent: action.discountPercent,
          expiresAt: '',
          productIds: [],
        },
      })
      setMessages((current) => [...current, {
        id: `${Date.now()}-coupon`,
        role: 'assistant',
        content: data.message,
      }])
      window.dispatchEvent(new CustomEvent('alpha-matx-coupon-created'))
      navigate('/admin?section=coupons')
      return
    }
    if (action.type === 'add_to_cart') {
      try {
        const product = products.find(({ slug }) => slug === action.productSlug)
          || await apiRequest(`/products/${encodeURIComponent(action.productSlug)}`)
        const result = addToCart(product, action.quantity, action.color, action.size)
        setMessages((current) => [...current, {
          id: `${Date.now()}-cart`,
          role: 'assistant',
          content: result.message,
        }])
      } catch (requestError) {
        setError(requestError.message)
      }
    }
  }

  const confirmCouponCreation = async (action) => {
    setBusy(true)
    setError('')
    try {
      await executeAction(action)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const sendMessage = async (event) => {
    event?.preventDefault()
    const content = message.trim()
    if (!content || busy) return
    setMessage('')
    setError('')
    const history = messages
      .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
      .slice(-8)
      .map(({ role, content: entryContent }) => ({ role, content: entryContent }))
    const nextMessages = [...messages, { id: `${Date.now()}-user`, role: 'user', content }]
    setMessages(nextMessages)
    setBusy(true)
    try {
      const data = await apiRequest('/ai/chat', {
        method: 'POST',
        auth: true,
        body: {
          message: content,
          history,
          currentProductSlug: readCurrentProductSlug(location.pathname),
        },
      })
      const assistantMessage = {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: data.reply,
        products: data.products || [],
        relatedProducts: data.relatedProducts || [],
        action: data.action,
        recommendedSize: data.recommendedSize || '',
      }
      setMessages((current) => [...current, assistantMessage])
      await executeAction(data.action, data.products || [])
      speak(data.reply)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  const addVariantProduct = async (assistantMessage, size, color) => {
    const action = assistantMessage.action
    try {
      const product = assistantMessage.products.find(({ slug }) => slug === action.productSlug)
        || await apiRequest(`/products/${encodeURIComponent(action.productSlug)}`)
      const selectedColor = product.colors?.find((option) => option.name === color)
      const result = addToCart(product, 1, selectedColor || null, size)
      setMessages((current) => [...current, {
        id: `${Date.now()}-variant`,
        role: 'assistant',
        content: result.message,
      }])
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const startListening = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceMessage('Voice recognition is not available in this browser.')
      return
    }
    speechRecognitionRef.current?.stop()
    const recognition = new Recognition()
    recognition.lang = speechLanguage === 'auto' ? navigator.language || 'en-US' : speechLanguage
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      setMessage(event.results[0][0].transcript)
      setVoiceMessage('Transcript ready. Review it, then send.')
      inputRef.current?.focus()
    }
    recognition.onerror = (event) => {
      const errorMessages = {
        'not-allowed': 'Allow microphone access for this site in your browser, then try again.',
        'service-not-allowed': 'Voice recognition is blocked by the browser. Check site permissions and try again.',
        'audio-capture': 'No microphone was found. Connect a microphone and try again.',
        'no-speech': 'No speech was detected. Try speaking again.',
        network: 'Voice recognition is temporarily unavailable. Try again or type your message.',
      }
      setVoiceMessage(errorMessages[event.error] || 'Voice input could not be captured. Check microphone permission and try again.')
    }
    recognition.onend = () => { speechRecognitionRef.current = null }
    speechRecognitionRef.current = recognition
    setVoiceMessage('Listening…')
    try {
      recognition.start()
    } catch {
      speechRecognitionRef.current = null
      setVoiceMessage('Voice recognition could not start. Check microphone permission and try again.')
    }
  }

  const getBriefing = async () => {
    setBusy(true)
    setError('')
    setVoiceMessage('')
    try {
      const data = await apiRequest('/ai/admin/briefing', {
        method: 'POST',
        auth: true,
        body: { language: speechLanguage === 'auto' ? navigator.language || 'en-US' : speechLanguage },
      })
      setMessages((current) => [...current, {
        id: `${Date.now()}-briefing`,
        role: 'assistant',
        content: data.briefing,
      }])
      speak(data.briefing)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`alpha-agent${open ? ' is-open' : ''}`}>
      {open && (
        <section className="alpha-agent-panel" aria-label="Alpha_MATX assistant">
          <header className="alpha-agent-header">
            <span className="alpha-agent-avatar"><Bot size={19} /></span>
            <div><strong>Alpha_MATX Agent</strong><small>{audience} · multilingual AI</small></div>
            <button type="button" className="alpha-agent-close" onClick={() => setOpen(false)} aria-label="Close assistant"><X size={18} /></button>
          </header>
          <div className="alpha-agent-toolbar">
            {isAdmin ? (
              <>
                <label><span>Voice language</span><select value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)}>{speechLanguages.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}</select></label>
                <button type="button" className={`alpha-voice-toggle${voiceEnabled ? ' selected' : ''}`} onClick={() => setVoiceEnabled((enabled) => !enabled)} aria-pressed={voiceEnabled}><Volume2 size={14} /> Voice {voiceEnabled ? 'on' : 'off'}</button>
                <button type="button" className="alpha-briefing-button" disabled={busy} onClick={getBriefing}><Sunrise size={14} /> Morning briefing</button>
              </>
            ) : <p><Sparkles size={14} /> Ask anything or find a product</p>}
          </div>
          <div className="alpha-agent-messages" ref={listRef} aria-live="polite">
            {!messages.length && (
              <div className="alpha-agent-welcome">
                <span><Sparkles size={18} /></span>
                <strong>How can I help?</strong>
                <p>Ask in your language about products, shopping, or anything else.</p>
              </div>
            )}
            {messages.map((entry) => (
              <article className={`alpha-agent-message is-${entry.role}`} key={entry.id}>
                <p>{entry.content}</p>
                {entry.products?.length > 0 && (
                  <div className="alpha-agent-products">
                    {entry.products.map((product) => (
                      <button type="button" className="alpha-agent-product" key={product._id} onClick={() => navigate(`/products/${encodeURIComponent(product.slug)}`)}>
                        <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                        <span><strong>{product.name}</strong><small>{formatPrice(product.price, 'PKR')}</small></span>
                        <ArrowUpRight size={14} />
                      </button>
                    ))}
                  </div>
                )}
                {entry.relatedProducts?.length > 0 && (
                  <div className="alpha-agent-related">
                    {entry.relatedProducts.map((product) => (
                      <button type="button" key={product._id} onClick={() => navigate(`/products/${encodeURIComponent(product.slug)}`)}>{product.name} <ArrowUpRight size={12} /></button>
                    ))}
                  </div>
                )}
                {entry.recommendedSize && <small className="alpha-agent-size-note">Suggested size: {entry.recommendedSize}. Please check the product’s fit details.</small>}
                {entry.action?.type === 'select_variant' && (
                  <VariantPicker action={entry.action} onAdd={(size, color) => addVariantProduct(entry, size, color)} />
                )}
                {entry.action?.type === 'coupon_draft' && isAdmin && (
                  <button type="button" className="alpha-agent-coupon" disabled={busy} onClick={() => confirmCouponCreation(entry.action)}>
                  <Check size={14} /> Create all-products {entry.action.code} · {entry.action.discountPercent}% coupon
                  </button>
                )}
              </article>
            ))}
            {busy && <div className="alpha-agent-thinking"><span /><span /><span /> Thinking…</div>}
            {error && <p className="alpha-agent-error" role="alert">{error}</p>}
          </div>
          {isAdmin && (
            <button type="button" className="alpha-agent-mic" onClick={startListening}>
              <Mic size={15} /> Speak to Jarvis
            </button>
          )}
          {voiceMessage && <p className="alpha-agent-voice-status" role="status">{voiceMessage}</p>}
          <form className="alpha-agent-compose" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="alpha-agent-message">Message Alpha_MATX Agent</label>
            <input id="alpha-agent-message" ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1200} placeholder="Write a message…" disabled={busy} />
            <button type="submit" disabled={!message.trim() || busy} aria-label="Send message"><Send size={17} /></button>
          </form>
          <small className="alpha-agent-disclaimer">AI can make mistakes. Check product details before ordering.</small>
        </section>
      )}
      <button type="button" className="alpha-agent-launcher" onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-label={open ? 'Close Alpha_MATX Agent' : 'Open Alpha_MATX Agent'}>
        {open ? <ChevronDown size={20} /> : <><Sparkles size={18} /><span>Alpha_MATX</span></>}
      </button>
    </div>
  )
}

const VariantPicker = ({ action, onAdd }) => {
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')

  return (
    <div className="alpha-agent-variant-picker">
      {action.sizes?.length > 0 && (
        <label>Size<select value={size} onChange={(event) => setSize(event.target.value)}><option value="">Choose size</option>{action.sizes.map((option) => <option key={option}>{option}</option>)}</select></label>
      )}
      {action.colors?.length > 0 && (
        <label>Color<select value={color} onChange={(event) => setColor(event.target.value)}><option value="">Choose color</option>{action.colors.map((option) => <option key={option}>{option}</option>)}</select></label>
      )}
      <button type="button" disabled={(action.sizes?.length > 0 && !size) || (action.colors?.length > 0 && !color)} onClick={() => onAdd(size, color)}><ShoppingBag size={14} /> Add to cart</button>
    </div>
  )
}

export default AlphaMatxAgent
