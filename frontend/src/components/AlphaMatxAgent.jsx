import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Ellipsis,
  History,
  LoaderCircle,
  Maximize2,
  Mic,
  MicOff,
  MessageSquarePlus,
  Minimize2,
  PackageCheck,
  Pencil,
  Send,
  ShoppingBag,
  Sparkles,
  Sunrise,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import useAuth from '../context/useAuth'
import { useCart } from '../context/useCart'
import {
  extractSpeechChunks,
  normalizeTranscript,
  parseSseFrames,
} from '../lib/alphaMatxSpeech'
import ImageCropUploader from './ImageCropUploader'
import { API_URL, apiRequest, formatPrice, resolveMediaUrl } from '../lib/api'
import {
  buildCatalogSearchParams,
  createToolSuccess,
  getNextOrderStatus,
  resolveAdminOrderCommand,
  isExplicitNavigationCommand,
  resolveExplicitNavigationCommand,
  resolveCatalogCategory,
  resolveAdminProductEditRequest,
  SITE_CAPABILITY_REGISTRY,
} from '../lib/alphaMatxCapabilities'

const speechLanguages = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'roman-urdu', label: 'Roman Urdu' },
  { value: 'ur-PK', label: 'Urdu' },
  { value: 'en-US', label: 'English' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'pa-IN', label: 'Punjabi' },
  { value: 'ar-SA', label: 'Arabic' },
  { value: 'bn-BD', label: 'Bengali' },
  { value: 'es-ES', label: 'Spanish' },
  { value: 'fr-FR', label: 'French' },
  { value: 'zh-CN', label: 'Chinese' },
  { value: 'de-DE', label: 'German (Deutsch)' },
  { value: 'it-IT', label: 'Italian (Italiano)' },
  { value: 'pt-PT', label: 'Portuguese (Português)' },
  { value: 'pt-BR', label: 'Portuguese — Brazil' },
  { value: 'ru-RU', label: 'Russian (Русский)' },
  { value: 'tr-TR', label: 'Turkish (Türkçe)' },
  { value: 'fa-IR', label: 'Persian/Farsi (فارسی)' },
  { value: 'nl-NL', label: 'Dutch (Nederlands)' },
  { value: 'sv-SE', label: 'Swedish (Svenska)' },
  { value: 'no-NO', label: 'Norwegian (Norsk)' },
  { value: 'da-DK', label: 'Danish (Dansk)' },
  { value: 'fi-FI', label: 'Finnish (Suomi)' },
  { value: 'pl-PL', label: 'Polish (Polski)' },
  { value: 'cs-CZ', label: 'Czech (Čeština)' },
  { value: 'sk-SK', label: 'Slovak (Slovenčina)' },
  { value: 'uk-UA', label: 'Ukrainian (Українська)' },
  { value: 'el-GR', label: 'Greek (Ελληνικά)' },
  { value: 'he-IL', label: 'Hebrew (עברית)' },
  { value: 'sw-KE', label: 'Swahili (Kiswahili)' },
  { value: 'id-ID', label: 'Indonesian (Bahasa Indonesia)' },
  { value: 'ms-MY', label: 'Malay (Bahasa Melayu)' },
  { value: 'th-TH', label: 'Thai (ไทย)' },
  { value: 'vi-VN', label: 'Vietnamese (Tiếng Việt)' },
  { value: 'ja-JP', label: 'Japanese (日本語)' },
  { value: 'ko-KR', label: 'Korean (한국어)' },
  { value: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { value: 'te-IN', label: 'Telugu (తెలుగు)' },
  { value: 'mr-IN', label: 'Marathi (मराठी)' },
  { value: 'gu-IN', label: 'Gujarati (ગુજરાતી)' },
  { value: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'ml-IN', label: 'Malayalam (മലയാളം)' },
  { value: 'ne-NP', label: 'Nepali (नेपाली)' },
  { value: 'si-LK', label: 'Sinhala (සිංහල)' },
  { value: 'my-MM', label: 'Burmese (မြန်မာ)' },
  { value: 'km-KH', label: 'Khmer (ខ្មែរ)' },
  { value: 'lo-LA', label: 'Lao (ລາວ)' },
  { value: 'fil-PH', label: 'Filipino (Tagalog)' },
  { value: 'am-ET', label: 'Amharic (አማርኛ)' },
  { value: 'ha-NG', label: 'Hausa' },
  { value: 'yo-NG', label: 'Yoruba' },
  { value: 'zu-ZA', label: 'Zulu (isiZulu)' },
]
const geminiSpeechVoices = [
  { value: 'Aoede', label: 'Aoede · Warm' },
  { value: 'Charon', label: 'Charon · Deep' },
  { value: 'Fenrir', label: 'Fenrir · Expressive' },
  { value: 'Kore', label: 'Kore · Clear' },
  { value: 'Puck', label: 'Puck · Upbeat' },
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

const formatRequestTime = (value) => value
  ? new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
  }).format(new Date(value))
  : 'Time unavailable'

const isAffirmativeConfirmation = (value) => /^(?:ok(?:ay)?|yes|y|confirm|submit|go ahead|haan|han|theek hai|kar dein|kar do|ہاں|جی ہاں|ٹھیک ہے|منظور|تصدیق|جمع کرو)[.! ]*$/i
  .test(value.trim())

const isExplicitApproval = (value) => {
  if (/\b(?:don't|dont|do not|not|never|cancel|reject|no)\b|(?:نہ|مت|نہیں|لا)\s*(?:کریں|کرو)?/i.test(value)) return false
  return /\b(?:approve|publish|manzoor|approve kar do|approve kr do|kar dein)\b/i.test(value)
    || /(?:منظور|اپروو|منظور کریں|منظور کرو)/.test(value)
}

const isExplicitPaymentConfirmation = (value) => {
  if (/\b(?:don't|dont|do not|not|never|cancel|reject|no)\b|(?:نہ|مت|نہیں|لا)\s*(?:کریں|کرو)?/i.test(value)) return false
  return /\b(?:confirm|mark)\b.*\b(?:payment|paid)\b|\b(?:payment|paid)\b.*\b(?:confirm|mark)\b/i.test(value)
    || /(?:ادائیگی کی تصدیق|پیمنٹ کنفرم|پیسے موصول)/i.test(value)
}

const getAdminNavigationPattern = (terms) => {
  const command = '(?:open|show|go to|kholo|khol do|dikhao|dikhayen)'
  const reverseCommand = '(?:open|show|kholo|khol do|dikhao|dikhayen)'
  return new RegExp(`^(?:(?:${command})\\s+(?:(?:the|my)\\s+)?(?:${terms})|(?:${terms})\\s+${reverseCommand}|(?:${terms}))\\s*[.!?]*$`, 'i')
}

const getLocalAdminSection = (value) => {
  const text = value.toLowerCase().trim()
  if (/orders?|آرڈر/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'orders'
  if (/products?|پروڈکٹ|مصنوعات/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'products'
  if (/seller requests?|سیلر/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'seller-requests'
  if (/sales?|revenue|سیلز/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'sales'
  if (/users?|customers?|customers?/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'users'
  if (/complaints?|شکایت/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'complaints'
  if (/dashboard|admin panel|ڈیش بورڈ|اوورویو/.test(text) && /(open|show|go to|kholo|khol do|dikhao|dikhayen|section|wala)/i.test(text)) return 'overview'
  const sectionCommands = [
    { section: 'overview', pattern: getAdminNavigationPattern('overview|dashboard|home') },
    { section: 'orders', pattern: getAdminNavigationPattern('orders?|order list') },
    { section: 'products', pattern: getAdminNavigationPattern('products?|catalog') },
    { section: 'seller-requests', pattern: getAdminNavigationPattern('seller requests?|vendor requests?') },
    { section: 'sales', pattern: getAdminNavigationPattern('sales|revenue') },
    { section: 'users', pattern: getAdminNavigationPattern('users?|customers?') },
    { section: 'complaints', pattern: getAdminNavigationPattern('complaints?|support tickets?') },
    { section: 'settings', pattern: getAdminNavigationPattern('settings?|contact') },
  ]
  const command = sectionCommands.find(({ pattern }) => pattern.test(text))
  if (command) return command.section
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:ڈیش بورڈ|اوورویو)|(?:ڈیش بورڈ|اوورویو).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'overview'
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:آرڈر|آرڈرز)|(?:آرڈر|آرڈرز).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'orders'
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:پروڈکٹ|مصنوعات)|(?:پروڈکٹ|مصنوعات).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'products'
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:سیلر ریکویسٹ|سیلر درخواست)|(?:سیلر ریکویسٹ|سیلر درخواست).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'seller-requests'
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:سیلز|آمدنی)|(?:سیلز|آمدنی).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'sales'
  if (/(?:کھولو|دکھاؤ|دکھائیں).*(?:شکایت|شکایات)|(?:شکایت|شکایات).*(?:کھولو|دکھاؤ|دکھائیں)/.test(text)) return 'complaints'
  return ''
}

const getLocalSellerSection = (value) => {
  const text = value.toLowerCase()
  const dashboardCommand = /(?:open|show|go to|kholo|khol do|dikhao|dikhayen)\b/
  if (!dashboardCommand.test(text) && !/seller (?:dashboard|workspace|panel)|سیلر ڈیش بورڈ/.test(text)) return ''
  if (/seller dashboard|seller workspace|seller panel|سیلر ڈیش بورڈ/.test(text)) return 'overview'
  if (/seller.*(?:product|listing)|(?:product|listing).*seller|مصنوعات|پروڈکٹ/.test(text)) return 'products'
  if (/category request|seller.*categories|کیٹیگری/.test(text)) return 'categoryRequests'
  if (/coupon|کپن/.test(text)) return 'coupons'
  if (/purchase|supplier|خریداری/.test(text)) return 'purchases'
  if (/order|آرڈر/.test(text)) return 'orders'
  if (/complaint|شکایت/.test(text)) return 'complaints'
  return ''
}

const getSpeechLocale = (text, selectedLanguage) => {
  if (selectedLanguage === 'roman-urdu') return 'ur-PK'
  if (selectedLanguage !== 'auto') return selectedLanguage
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN'
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN'
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-BD'
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN'
  if (/[\u0600-\u06FF]/.test(text)) {
    if (/[ٻڄڃڻڙڊڏڳڪ]/.test(text)) return 'sd-PK'
    return /[ٹڈڑںھۂے]/.test(text) ? 'ur-PK' : 'ar-SA'
  }
  if (/\b(?:mujhe|chahiye|dikhao|dikhayen|batao|kya|kaise|kyun|hai|hain|hy|acha|yaar|kar(?:na|do|dein)|aur|mein|mera|meri)\b/i.test(text)) {
    return 'ur-PK'
  }
  return 'auto'
}

const enforceRomanUrduScript = (text, mode = 'auto') => {
  if (!text) return ''
  const romanUrduDetected = mode === 'roman-urdu'
    || (
      mode === 'auto'
      && !/[\u0900-\u097F\u0600-\u06FF]/.test(text)
      && /\b(?:mujhe|chahiye|dikhao|dikhayen|batao|kya|kaise|kyun|hai|hain|hy|acha|yaar|kar(?:na|do|dein)|aur|mein|mera|meri|please|thank)\b/i.test(text)
    )
  if (!romanUrduDetected) return text
  return text
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code <= 127
    })
    .join('')
    .trim()
}

const isRomanUrduText = (text) => (
  /[\u0900-\u097F\u0600-\u06FF]/.test(text) === false
  && /\b(?:mujhe|chahiye|dikhao|dikhayen|batao|kya|kaise|kyun|hai|hain|hy|acha|yaar|kar(?:na|do|dein)|aur|mein|mera|meri|hal|haal|shukriya|kahan|kaisa|kaisi|ho|ap|tum|aap|raha|rahi|rahe|wala|wali|ka|ki|ke)\b/i.test(text)
)

const createChatSession = (messages = []) => ({
  id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  title: 'New chat',
  isRenamed: false,
  updatedAt: Date.now(),
  messages,
})

const readChatSessions = (storageKey) => {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (!Array.isArray(stored)) return []
    return stored
      .filter((chat) => chat && typeof chat.id === 'string' && Array.isArray(chat.messages))
      .slice(0, 40)
      .map((chat) => ({
        id: chat.id,
        title: typeof chat.title === 'string' ? chat.title : 'New chat',
        isRenamed: Boolean(chat.isRenamed),
        updatedAt: Number(chat.updatedAt) || 0,
        messages: chat.messages
          .filter((entry) => (
            entry
            && ['user', 'assistant'].includes(entry.role)
            && typeof entry.content === 'string'
          ))
          .slice(-100)
          .map(({ id, role, content }) => ({
            id: typeof id === 'string' ? id : `restored-${Math.random().toString(36).slice(2, 10)}`,
            role,
            content,
          })),
      }))
  } catch {
    return []
  }
}

const getChatTitle = (messages) => {
  const firstUserMessage = messages.find((entry) => entry.role === 'user')?.content?.trim()
  if (!firstUserMessage) return 'New chat'
  return firstUserMessage.length > 42 ? `${firstUserMessage.slice(0, 39)}…` : firstUserMessage
}

const conciseRomanUrduReply = (text) => {
  if (!text) return ''
  const cleaned = text
    .replace(/[\u0900-\u097F\u0600-\u06FF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*[,;.!?]+\s*){2,}/g, '. ')
    .trim()
  if (!cleaned) return ''
  const sentences = cleaned.match(/[^.!?]+[.!?]?/g) || [cleaned]
  return sentences
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .join(' ')
}

const AlphaMatxAgent = () => {
  const { user } = useAuth()
  const [displayMode, setDisplayMode] = useState(() => {
    const savedMode = localStorage.getItem('alpha-matx-display-mode')
    if (['expanded', 'compact'].includes(savedMode)) return savedMode
    return window.matchMedia('(min-width: 1101px)').matches ? 'expanded' : 'hidden'
  })
  const open = displayMode !== 'hidden'
  const setOpen = (nextOpen) => setDisplayMode(nextOpen ? 'expanded' : 'hidden')
  return <AlphaMatxAgentPanel
    key={`${user?._id || 'guest'}-${user?.role || ''}-${user?.accountType || ''}`}
    user={user}
    open={open}
    setOpen={setOpen}
    displayMode={displayMode}
    setDisplayMode={setDisplayMode}
  />
}

const AlphaMatxAgentPanel = ({ user, open, setOpen, displayMode, setDisplayMode }) => {
  const {
    items: cartItems,
    addToCart,
    setQuantity,
    removeFromCart,
  } = useCart()
  const navigate = useNavigate()
  const location = useLocation()
  const chatStorageKey = `alpha-matx-chat-history:${user?._id || 'guest'}:${user?.role || 'customer'}:${user?.accountType || 'standard'}`
  const [chatSessions, setChatSessions] = useState(() => {
    const storedSessions = readChatSessions(chatStorageKey)
    return storedSessions.length ? storedSessions : [createChatSession()]
  })
  const [selectedChatId, setSelectedChatId] = useState(() => (
    chatSessions.slice().sort((first, second) => second.updatedAt - first.updatedAt)[0]?.id
  ))
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState(() => (
    chatSessions.find((chat) => chat.id === selectedChatId)?.messages || []
  ))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [speechLanguage, setSpeechLanguage] = useState('auto')
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [geminiVoice, setGeminiVoice] = useState(() => {
    const savedVoice = localStorage.getItem('alpha-matx-gemini-voice')
    return geminiSpeechVoices.some(({ value }) => value === savedVoice) ? savedVoice : 'Aoede'
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeChatActionId, setActiveChatActionId] = useState('')
  const [renamingChatId, setRenamingChatId] = useState('')
  const [renameChatTitle, setRenameChatTitle] = useState('')
  const [voiceMessage, setVoiceMessage] = useState('')
  const [liveVoice, setLiveVoice] = useState(false)
  const [liveAgentStatus, setLiveAgentStatus] = useState('idle')
  const [liveMuted, setLiveMuted] = useState(false)
  const [taskActivity, setTaskActivity] = useState({ phase: 'idle', label: 'Ready', context: '' })
  const [isUserSpeaking, setIsUserSpeaking] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [viewportSize, setViewportSize] = useState(() => ({
    height: typeof window === 'undefined' ? 0 : window.visualViewport?.height || window.innerHeight,
    offsetTop: typeof window === 'undefined' ? 0 : window.visualViewport?.offsetTop || 0,
  }))
  const [pendingSellerDraft, setPendingSellerDraft] = useState(null)
  const [pendingComplaintDraft, setPendingComplaintDraft] = useState(null)
  const [pendingReviewDraft, setPendingReviewDraft] = useState(null)
  const [adminUnreadCount, setAdminUnreadCount] = useState(0)
  const [adminBriefingSummary, setAdminBriefingSummary] = useState(null)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const panelRef = useRef(null)
  const launcherRef = useRef(null)
  const liveVoiceClientRef = useRef(null)
  const liveVoiceStartingRef = useRef(false)
  const liveTranscriptMessageRefs = useRef({ userId: '', assistantId: '', lastRole: '' })
  const liveTranscriptTextRefs = useRef({ user: '', assistant: '' })
  const abortControllerRef = useRef(null)
  const speechAudioRef = useRef(null)
  const speechAudioUrlRef = useRef('')
  const speechQueueRef = useRef([])
  const speechQueueActiveRef = useRef(false)
  const streamingSpeechBufferRef = useRef('')
  const speechFetchControllerRef = useRef(null)
  const speechRequestIdRef = useRef(0)
  const sendMessageRef = useRef(null)
  const startLiveVoiceCaptureRef = useRef(null)
  const stopLiveVoiceCaptureRef = useRef(null)
  const speakRef = useRef(null)
  const isLiveRef = useRef(false)
  const liveVoiceRef = isLiveRef
  const conversationBusyRef = useRef(false)
  const turnLockRef = useRef(false)
  const speechActiveRef = useRef(false)
  const rateLimitedUntilRef = useRef(0)
  const voiceEnabledRef = useRef(voiceEnabled)
  const chatLongPressTimerRef = useRef(null)
  const suppressHistoryClickRef = useRef(false)
  const closeAssistantRef = useRef(null)
  const launcherToggleEventTimeRef = useRef(-1)
  const openRef = useRef(open)
  const seenAdminRequestIdsRef = useRef(new Set())
  const seenAdminOrderIdsRef = useRef(new Set())
  const seenAdminSellerIdsRef = useRef(new Set())
  const isAdmin = user?.role === 'admin'
  const isSeller = user?.role === 'user' && user?.accountType === 'seller'
  const audience = isAdmin ? 'Administrator' : isSeller ? 'Seller' : 'Shopping assistant'

  useEffect(() => {
    liveVoiceRef.current = liveVoice
  }, [liveVoice, liveVoiceRef])

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled
  }, [voiceEnabled])

  useEffect(() => {
    try {
      localStorage.setItem('alpha-matx-display-mode', displayMode)
    } catch (storageError) {
      console.warn('Alpha_MATX display preference could not be saved.', storageError)
    }
    const root = document.getElementById('root')
    root?.classList.toggle('has-expanded-agent', displayMode === 'expanded' && !isAdmin)
    return () => root?.classList.remove('has-expanded-agent')
  }, [displayMode, isAdmin])

  useEffect(() => {
    const visualViewport = window.visualViewport
    const updateViewportSize = () => {
      const height = visualViewport?.height || window.innerHeight
      const offsetTop = visualViewport?.offsetTop || 0
      setViewportSize((current) => (
        current.height === height && current.offsetTop === offsetTop
          ? current
          : { height, offsetTop }
      ))
    }

    window.addEventListener('resize', updateViewportSize)
    window.addEventListener('orientationchange', updateViewportSize)
    visualViewport?.addEventListener('resize', updateViewportSize)
    visualViewport?.addEventListener('scroll', updateViewportSize)
    return () => {
      window.removeEventListener('resize', updateViewportSize)
      window.removeEventListener('orientationchange', updateViewportSize)
      visualViewport?.removeEventListener('resize', updateViewportSize)
      visualViewport?.removeEventListener('scroll', updateViewportSize)
    }
  }, [])

  const stopSpeechPlayback = () => {
    speechRequestIdRef.current += 1
    speechFetchControllerRef.current?.abort()
    speechFetchControllerRef.current = null
    const audio = speechAudioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    speechAudioRef.current = null
    if (speechAudioUrlRef.current) URL.revokeObjectURL(speechAudioUrlRef.current)
    speechAudioUrlRef.current = ''
  }

  const clearSpeechQueue = () => {
    speechQueueRef.current = []
    speechQueueActiveRef.current = false
    streamingSpeechBufferRef.current = ''
  }

  const interruptForBargeIn = () => {
    const wasBusy = speechActiveRef.current
      || speechQueueActiveRef.current
      || conversationBusyRef.current
    if (!wasBusy) return
    if (speechActiveRef.current) stopSpeechPlayback()
    clearSpeechQueue()
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    conversationBusyRef.current = false
    turnLockRef.current = false
    speechActiveRef.current = false
    setIsSpeaking(false)
    setBusy(false)
    setLiveAgentStatus('listening')
    setVoiceMessage('Interrupted. Listening…')
  }

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, busy, open])

  const persistedChatSessions = useMemo(() => {
    const saveProductReferences = (products) => (
      Array.isArray(products)
        ? products.slice(0, 6).flatMap((product) => (
          typeof product?.slug === 'string'
            ? [{
              _id: String(product._id || ''),
              slug: product.slug,
              name: typeof product.name === 'string' ? product.name : '',
              imageUrl: typeof product.imageUrl === 'string' ? product.imageUrl : '',
              price: Number.isFinite(Number(product.price)) ? Number(product.price) : 0,
              sizes: Array.isArray(product.sizes) ? product.sizes.filter((size) => typeof size === 'string').slice(0, 20) : [],
              colors: Array.isArray(product.colors)
                ? product.colors.filter((color) => typeof color?.name === 'string').slice(0, 20)
                : [],
            }]
            : []
        ))
        : []
    )
    const safeMessages = messages
      .filter((entry) => ['user', 'assistant'].includes(entry.role) && typeof entry.content === 'string')
      .map(({ id, role, content, products, relatedProducts }) => ({
        id,
        role,
        content,
        ...(products?.length ? { products: saveProductReferences(products) } : {}),
        ...(relatedProducts?.length ? { relatedProducts: saveProductReferences(relatedProducts) } : {}),
      }))
      .slice(-100)
    const lastMessageTime = Number(messages.at(-1)?.id?.split('-')[0])
    return chatSessions.map((chat) => chat.id === selectedChatId
      ? {
        ...chat,
        title: chat.isRenamed ? chat.title : getChatTitle(safeMessages),
        updatedAt: Number.isFinite(lastMessageTime) && lastMessageTime > 0
          ? lastMessageTime
          : chat.updatedAt,
        messages: safeMessages,
      }
      : chat)
  }, [chatSessions, messages, selectedChatId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(chatStorageKey, JSON.stringify(persistedChatSessions))
      } catch (storageError) {
        console.warn('Alpha_MATX chat history could not be saved.', storageError)
        setError('Chat history could not be saved on this device.')
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [persistedChatSessions, chatStorageKey])

  const markUserSpeechActivity = (active) => setIsUserSpeaking(active)

  const addLiveTranscript = (role, text) => {
    if (!text?.trim()) return
    const refs = liveTranscriptMessageRefs.current
    if (role === 'user' && refs.lastRole === 'assistant') {
      refs.userId = ''
      refs.assistantId = ''
      liveTranscriptTextRefs.current = { user: '', assistant: '' }
    }
    refs.lastRole = role
    const messageId = role === 'user'
      ? (refs.userId ||= `${Date.now()}-live-user`)
      : (refs.assistantId ||= `${Date.now()}-live-assistant`)
    liveTranscriptTextRefs.current[role] += text
    const content = liveTranscriptTextRefs.current[role]
    setMessages((current) => {
      const exists = current.some((entry) => entry.id === messageId)
      return exists
        ? current.map((entry) => entry.id === messageId ? { ...entry, content } : entry)
        : [...current, { id: messageId, role, content }]
    })
  }

  const appendShoppingResult = (content, products = []) => {
    setMessages((current) => [...current, {
      id: `${Date.now()}-shopping-tool`,
      role: 'assistant',
      content,
      products,
    }])
  }

  const waitForAppRoute = async (expectedPath, previousHref = '') => {
    const expectedUrl = expectedPath
      ? new URL(expectedPath, window.location.origin)
      : null
    for (let attempt = 0; attempt < 90; attempt += 1) {
      const currentUrl = new URL(window.location.href)
      const matchesExpected = expectedUrl
        && currentUrl.pathname === expectedUrl.pathname
        && currentUrl.search === expectedUrl.search
        && currentUrl.hash === expectedUrl.hash
      if (matchesExpected || (!expectedUrl && currentUrl.href !== previousHref)) {
        return `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`
      }
      await new Promise((resolve) => window.setTimeout(resolve, 16))
    }
    const actualPath = `${window.location.pathname}${window.location.search}${window.location.hash}`
    throw new Error(expectedPath
      ? `Navigation did not reach ${expectedPath}; the application is at ${actualPath}.`
      : 'There is no previous in-app page to return to.')
  }

  const getTaskLabel = (toolName, args) => {
    if (toolName === 'open_category' || toolName === 'get_products_by_category') {
      return `Opening ${args.category || args.department || 'category'}`
    }
    if (toolName === 'navigate_to' || toolName === 'navigate_store') {
      return `Opening ${String(args.destination || 'page').replace(/-/g, ' ')}`
    }
    if (toolName === 'open_product') return `Opening ${args.productSlug || 'product'}`
    if (toolName === 'buy_now') return `Starting Buy Now for ${args.productSlug || 'product'}`
    if (toolName === 'search_products') return `Searching ${args.query || 'products'}`
    if (toolName === 'filter_products' || toolName === 'apply_filter') return 'Applying product filters'
    if (toolName === 'change_sort' || toolName === 'sort_products') return 'Changing product sort'
    if (toolName === 'select_product_variant') return 'Selecting product options'
    if (toolName === 'add_to_cart') return 'Adding to cart'
    if (toolName === 'remove_from_cart') return 'Removing from cart'
    if (toolName === 'update_cart_quantity') return 'Updating cart quantity'
    if (toolName === 'fill_checkout_fields') return 'Filling checkout details'
    if (toolName === 'update_profile') return 'Updating profile settings'
    if (toolName === 'review_checkout') return 'Reviewing checkout'
    if (toolName.startsWith('scroll_')) return 'Scrolling the page'
    return 'Finding catalog information'
  }

  const executeShoppingToolImplementation = async (toolName, args = {}) => {
    if (toolName === 'open_seller_dashboard' || toolName === 'seller_dashboard_action') {
      if (!isSeller) throw new Error('Seller Dashboard actions require a seller account.')
      const mutationActions = new Set(['create_product', 'update_product', 'set_product_visibility', 'create_coupon', 'set_coupon_active', 'request_category', 'create_purchase', 'record_purchase_payment', 'update_order_item_status'])
      if (mutationActions.has(args.action) && args.confirmed !== true) {
        throw new Error('This seller dashboard action needs explicit confirmation before it can run.')
      }
      const parsePayload = () => {
        if (!args.payload) return {}
        try {
          const payload = typeof args.payload === 'string' ? JSON.parse(args.payload) : args.payload
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('invalid')
          return payload
        } catch {
          throw new Error('Provide action fields as valid JSON payload.')
        }
      }
      if (['dashboard', 'briefing', 'refresh'].includes(args.action)) {
        const [dashboard, purchases, requests] = await Promise.all([
          apiRequest('/products/seller/dashboard', { auth: true }),
          apiRequest('/products/seller/purchases', { auth: true }),
          apiRequest('/products/seller/categories/requests', { auth: true }),
        ])
        return createToolSuccess('seller-dashboard', args.action === 'briefing' ? 'briefed' : 'read', { dashboard, purchases, requests })
      }
      if (args.action === 'generate_listing_copy') {
        return createToolSuccess('seller-listing-copy', 'generated', await apiRequest('/ai/seller/product-copy', { method: 'POST', auth: true, body: parsePayload() }))
      }
      if (args.action === 'check_listing') {
        return createToolSuccess('seller-listing', 'checked', await apiRequest('/ai/seller/product-check', { method: 'POST', auth: true, body: parsePayload() }))
      }
      if (args.action === 'create_product' || args.action === 'update_product') {
        const payload = parsePayload()
        const id = payload.productId || payload.id
        const data = await apiRequest(args.action === 'create_product' ? '/products/seller' : `/products/seller/${encodeURIComponent(id)}`, {
          method: args.action === 'create_product' ? 'POST' : 'PATCH', auth: true, body: payload,
        })
        return createToolSuccess('seller-product', args.action === 'create_product' ? 'created' : 'updated', data)
      }
      if (args.action === 'set_product_visibility') {
        const payload = parsePayload()
        const data = await apiRequest(`/products/seller/${encodeURIComponent(payload.productId || payload.id)}/visibility`, {
          method: 'PATCH', auth: true, body: { isActive: Boolean(payload.isActive) },
        })
        return createToolSuccess('seller-product', 'visibility-updated', data)
      }
      if (args.action === 'create_coupon') {
        return createToolSuccess('seller-coupon', 'created', await apiRequest('/coupons/seller', { method: 'POST', auth: true, body: parsePayload() }))
      }
      if (args.action === 'set_coupon_active') {
        const payload = parsePayload()
        const data = await apiRequest(`/coupons/seller/${encodeURIComponent(payload.couponId || payload.id)}`, {
          method: 'PATCH', auth: true, body: { isActive: Boolean(payload.isActive) },
        })
        return createToolSuccess('seller-coupon', 'updated', data)
      }
      if (args.action === 'request_category') {
        return createToolSuccess('seller-category-request', 'submitted', await apiRequest('/products/seller/categories/requests', { method: 'POST', auth: true, body: parsePayload() }))
      }
      if (args.action === 'create_purchase') {
        return createToolSuccess('seller-purchase', 'created', await apiRequest('/products/seller/purchases', { method: 'POST', auth: true, body: parsePayload() }))
      }
      if (args.action === 'record_purchase_payment') {
        const payload = parsePayload()
        const data = await apiRequest(`/products/seller/purchases/${encodeURIComponent(payload.purchaseId || payload.id)}/payments`, {
          method: 'POST', auth: true, body: payload,
        })
        return createToolSuccess('seller-purchase', 'payment-recorded', data)
      }
      if (args.action === 'update_order_item_status') {
        const payload = parsePayload()
        const data = await apiRequest(`/orders/seller/${encodeURIComponent(payload.orderId)}/products/${encodeURIComponent(payload.productId)}/status`, {
          method: 'PATCH', auth: true, body: { status: payload.status },
        })
        return createToolSuccess('seller-order-item', 'status-updated', data)
      }
      const sectionMap = {
        overview: 'overview',
        products: 'products',
        'category-requests': 'categoryRequests',
        coupons: 'coupons',
        purchases: 'purchases',
        orders: 'orders',
        complaints: 'complaints',
      }
      const actionSections = {
        open_products: 'products',
        open_category_requests: 'categoryRequests',
        open_coupons: 'coupons',
        open_purchases: 'purchases',
        open_orders: 'orders',
        open_complaints: 'complaints',
      }
      const section = sectionMap[args.section] || actionSections[args.action] || sectionMap.overview
      navigate(`/seller${section === 'overview' ? '' : `?section=${encodeURIComponent(section)}`}`)
      await waitForAppRoute(section === 'overview' ? '/seller' : `/seller?section=${encodeURIComponent(section)}`)
      return createToolSuccess('seller-dashboard', 'navigated', { section, resultingState: location.pathname })
    }

    if (toolName === 'open_admin_dashboard' || toolName === 'admin_dashboard_action') {
      if (!isAdmin) throw new Error('Admin Dashboard actions require an administrator account.')
      const mutationActions = new Set(['review_seller_product', 'review_category_request', 'create_product', 'update_product', 'delete_product', 'create_purchase', 'record_purchase_payment', 'update_customer', 'set_customer_active', 'archive_customer', 'delete_customer', 'restore_customer', 'save_contact_settings', 'test_email', 'create_coupon', 'set_coupon_active', 'delete_coupon', 'create_sale', 'cancel_sale', 'update_order_status', 'update_payment_status', 'update_complaint_status', 'reply_complaint', 'settle_order'])
      if (mutationActions.has(args.action) && args.confirmed !== true) throw new Error('This admin dashboard action needs explicit confirmation before it can run.')
      const parsePayload = () => {
        if (!args.payload) return {}
        try {
          const payload = typeof args.payload === 'string' ? JSON.parse(args.payload) : args.payload
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('invalid')
          return payload
        } catch {
          throw new Error('Provide action fields as valid JSON payload.')
        }
      }
      if (['dashboard', 'briefing', 'refresh'].includes(args.action)) {
        const [overview, products, users, orders] = await Promise.all([
          apiRequest('/admin/overview', { auth: true }), apiRequest('/products/admin', { auth: true }),
          apiRequest('/auth/admin/users', { auth: true }), apiRequest('/orders/admin', { auth: true }),
        ])
        return createToolSuccess('admin-dashboard', args.action === 'briefing' ? 'briefed' : 'read', { overview, products, users, orders })
      }
      if (args.action === 'review_seller_product') {
        const payload = parsePayload()
        return createToolSuccess('admin-product', 'reviewed', await apiRequest(`/products/admin/${encodeURIComponent(payload.productId || payload.id)}/approval`, { method: 'PATCH', auth: true, body: payload }))
      }
      if (args.action === 'review_category_request') {
        const payload = parsePayload()
        return createToolSuccess('admin-category-request', 'reviewed', await apiRequest(`/products/admin/categories/requests/${encodeURIComponent(payload.requestId || payload.id)}`, { method: 'PATCH', auth: true, body: payload }))
      }
      if (args.action === 'create_product' || args.action === 'update_product') {
        const payload = parsePayload()
        return createToolSuccess('admin-product', args.action === 'create_product' ? 'created' : 'updated', await apiRequest(args.action === 'create_product' ? '/products/admin' : `/products/admin/${encodeURIComponent(payload.productId || payload.id)}`, { method: args.action === 'create_product' ? 'POST' : 'PATCH', auth: true, body: payload }))
      }
      if (args.action === 'delete_product') {
        const payload = parsePayload()
        return createToolSuccess('admin-product', 'deleted', await apiRequest(`/products/admin/${encodeURIComponent(payload.productId || payload.id)}`, { method: 'DELETE', auth: true }))
      }
      if (args.action === 'create_purchase') return createToolSuccess('admin-purchase', 'created', await apiRequest('/admin/purchases', { method: 'POST', auth: true, body: parsePayload() }))
      if (args.action === 'record_purchase_payment') {
        const payload = parsePayload()
        return createToolSuccess('admin-purchase', 'payment-recorded', await apiRequest(`/admin/purchases/${encodeURIComponent(payload.purchaseId || payload.id)}/payments`, { method: 'POST', auth: true, body: payload }))
      }
      if (['update_customer', 'set_customer_active', 'restore_customer'].includes(args.action)) {
        const payload = parsePayload()
        return createToolSuccess('admin-user', 'updated', await apiRequest(`/auth/admin/users/${encodeURIComponent(payload.userId || payload.id)}`, { method: 'PATCH', auth: true, body: args.action === 'restore_customer' ? { isActive: true } : payload }))
      }
      if (['archive_customer', 'delete_customer'].includes(args.action)) {
        const payload = parsePayload()
        return createToolSuccess('admin-user', args.action === 'delete_customer' ? 'deleted' : 'archived', await apiRequest(`/auth/admin/users/${encodeURIComponent(payload.userId || payload.id)}`, { method: 'DELETE', auth: true, body: { mode: args.action === 'delete_customer' ? 'permanent' : 'archive' } }))
      }
      if (args.action === 'save_contact_settings') return createToolSuccess('admin-contact-settings', 'saved', await apiRequest('/settings/contact', { method: 'PUT', auth: true, body: parsePayload() }))
      if (args.action === 'test_email') return createToolSuccess('admin-email', 'tested', await apiRequest('/admin/email/test', { method: 'POST', auth: true }))
      if (args.action === 'create_coupon') return createToolSuccess('admin-coupon', 'created', await apiRequest('/coupons/admin', { method: 'POST', auth: true, body: parsePayload() }))
      if (args.action === 'set_coupon_active') {
        const payload = parsePayload()
        return createToolSuccess('admin-coupon', 'updated', await apiRequest(`/coupons/admin/${encodeURIComponent(payload.couponId || payload.id)}`, { method: 'PATCH', auth: true, body: { isActive: Boolean(payload.isActive) } }))
      }
      if (args.action === 'delete_coupon') {
        const payload = parsePayload()
        return createToolSuccess('admin-coupon', 'deleted', await apiRequest(`/coupons/admin/${encodeURIComponent(payload.couponId || payload.id)}`, { method: 'DELETE', auth: true }))
      }
      if (args.action === 'create_sale') return createToolSuccess('admin-sale', 'created', await apiRequest('/sales/admin', { method: 'POST', auth: true, body: parsePayload() }))
      if (args.action === 'cancel_sale') {
        const payload = parsePayload()
        return createToolSuccess('admin-sale', 'cancelled', await apiRequest(`/sales/admin/${encodeURIComponent(payload.productId)}/${encodeURIComponent(payload.saleId)}/cancel`, { method: 'PATCH', auth: true }))
      }
      if (args.action === 'update_order_status') {
        const payload = parsePayload()
        return createToolSuccess('admin-order', 'status-updated', await apiRequest(`/orders/admin/${encodeURIComponent(payload.orderId || payload.id)}/status`, { method: 'PATCH', auth: true, body: { status: payload.status } }))
      }
      if (args.action === 'update_payment_status') {
        const payload = parsePayload()
        return createToolSuccess('admin-order', 'payment-status-updated', await apiRequest(`/orders/admin/${encodeURIComponent(payload.orderId || payload.id)}/payment-status`, { method: 'PATCH', auth: true, body: { paymentStatus: payload.paymentStatus } }))
      }
      if (args.action === 'update_complaint_status') {
        const payload = parsePayload()
        return createToolSuccess('admin-complaint', 'status-updated', await apiRequest(`/admin/complaints/${encodeURIComponent(payload.complaintId || payload.id)}/status`, { method: 'PATCH', auth: true, body: { status: payload.status } }))
      }
      if (args.action === 'reply_complaint') {
        const payload = parsePayload()
        return createToolSuccess('admin-complaint', 'replied', await apiRequest(`/admin/complaints/${encodeURIComponent(payload.complaintId || payload.id)}/replies`, { method: 'POST', auth: true, body: { message: payload.message } }))
      }
      if (args.action === 'settle_order') {
        const payload = parsePayload()
        return createToolSuccess('admin-settlement', 'recorded', await apiRequest(`/orders/admin/${encodeURIComponent(payload.orderId)}/settlements/${encodeURIComponent(payload.sellerId)}`, { method: 'PATCH', auth: true, body: payload }))
      }
      const sectionMap = {
        overview: 'overview',
        products: 'products',
        'seller-requests': 'sellerRequests',
        orders: 'orders',
        'daily-sales': 'sales',
        sales: 'sales',
        customers: 'customers',
        coupons: 'coupons',
        purchases: 'purchases',
        complaints: 'complaints',
        reviews: 'reviews',
        contact: 'contact',
        'cookie-consent': 'cookieConsent',
      }
      const actionSections = {
        open_products: 'products',
        open_seller_requests: 'sellerRequests',
        open_orders: 'orders',
        open_daily_sales: 'sales',
        open_sales: 'sales',
        open_customers: 'customers',
        open_coupons: 'coupons',
        open_purchases: 'purchases',
        open_complaints: 'complaints',
        open_reviews: 'reviews',
        open_contact: 'contact',
        open_cookie_consent: 'cookieConsent',
      }
      const section = sectionMap[args.section] || actionSections[args.action] || sectionMap.overview
      navigate(`/admin${section === 'overview' ? '' : `?section=${encodeURIComponent(section)}`}`)
      await waitForAppRoute(section === 'overview' ? '/admin' : `/admin?section=${encodeURIComponent(section)}`)
      return createToolSuccess('admin-dashboard', 'navigated', { section, resultingState: location.pathname })
    }

    if (toolName === 'get_site_capabilities') {
      return createToolSuccess('website-capabilities', 'available', { capabilities: SITE_CAPABILITY_REGISTRY })
    }

    if (toolName === 'get_departments') {
      const departments = await apiRequest('/products/categories')
      appendShoppingResult(`The store has ${departments.length} available department${departments.length === 1 ? '' : 's'}.`)
      return createToolSuccess('departments', 'listed', {
        departments: departments.map(({ name, slug, subcategories }) => ({
          name, slug, subcategories: subcategories.map(({ name: categoryName, slug: categorySlug }) => ({ name: categoryName, slug: categorySlug })),
        })),
      })
    }

    if (toolName === 'get_categories' || toolName === 'get_subcategories') {
      const departments = await apiRequest('/products/categories')
      const departmentHint = typeof args.department === 'string' ? args.department.trim().toLowerCase() : ''
      const matches = departmentHint
        ? departments.filter((department) => (
          department.slug.toLowerCase() === departmentHint
          || department.name.toLowerCase() === departmentHint
        ))
        : departments
      const categories = matches.flatMap((department) => (
        (department.subcategories || []).map((subcategory) => ({
          department: department.name,
          departmentSlug: department.slug,
          name: subcategory.name,
          slug: subcategory.slug,
        }))
      ))
      appendShoppingResult(categories.length
        ? `I found ${categories.length} available category option${categories.length === 1 ? '' : 's'}.`
        : 'No matching category was found.')
      return createToolSuccess('categories', 'listed', { categories })
    }

    if (toolName === 'navigate_to') {
      const destinations = {
        home: '/', shop: '/#shop', cart: '/cart', checkout: '/checkout?cart=1',
        orders: '/orders', favorites: '/favorites', contact: '/contact', guides: '/guides',
        'top-selling': '/top-selling', trending: '/trending', 'new-arrivals': '/new-arrivals',
        featured: '/featured', 'hot-sale': '/hot-sale', 'most-recommended': '/most-recommended',
      }
      const destination = destinations[args.destination]
      if (!destination) throw new Error('That website page is not registered.')
      navigate(destination)
      const resultingState = await waitForAppRoute(destination)
      return createToolSuccess(args.destination, 'navigated', { path: destination, resultingState })
    }

    if (toolName === 'open_category') {
      const departments = await apiRequest('/products/categories')
      const category = typeof args.category === 'string' ? args.category : ''
      const department = typeof args.department === 'string' ? args.department : ''
      const resolved = resolveCatalogCategory(departments, category, department)
      if (!resolved) throw new Error('That department or category is not available in the approved catalog.')
      if (resolved.type === 'ambiguous') throw new Error(`That category name matches multiple departments. Options: ${resolved.matches.map((match) => match.department.name).join(', ')}.`)
      navigate(resolved.path)
      const resultingState = await waitForAppRoute(resolved.path)
      return createToolSuccess(resolved.type === 'subcategory' ? resolved.subcategory.name : resolved.department.name, resultingState, { path: resolved.path })
    }

    if (toolName === 'go_back') {
      const previousHref = window.location.href
      if (!Number.isInteger(window.history.state?.idx) || window.history.state.idx < 1) {
        throw new Error('There is no previous in-app page to return to.')
      }
      navigate(-1)
      const resultingState = await waitForAppRoute('', previousHref)
      return createToolSuccess('previous-in-app-page', 'navigated-back', { resultingState })
    }

    if (toolName === 'scroll_page') {
      const direction = args.direction || 'down'
      const amount = Math.min(2400, Math.max(100, Number(args.amount) || 600))
      const before = window.scrollY
      if (direction === 'top') window.scrollTo({ top: 0, behavior: 'auto' })
      else if (direction === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' })
      else window.scrollBy({ top: direction === 'up' ? -amount : amount, behavior: 'smooth' })
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const reachedBoundary = direction === 'top'
          ? window.scrollY <= 1
          : direction === 'bottom'
            ? window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
            : false
        if (reachedBoundary || (direction !== 'top' && direction !== 'bottom' && Math.abs(window.scrollY - before) >= 1)) break
        await new Promise((resolve) => window.setTimeout(resolve, 16))
      }
      const after = window.scrollY
      const atBoundary = direction === 'top'
        ? after <= 1
        : direction === 'bottom'
          ? after + window.innerHeight >= document.documentElement.scrollHeight - 2
          : false
      if (Math.abs(after - before) < 1 && !atBoundary) throw new Error('The page did not move when the scroll was requested.')
      return createToolSuccess('website-page', 'scrolled', { direction, amount, moved: after - before, atBoundary })
    }

    if (toolName === 'scroll_container' || toolName === 'scroll_to_element') {
      const target = args.target || 'page'
      const element = target === 'page'
        ? document.documentElement
        : document.getElementById(target)
          || document.querySelector(`[data-agent-scroll="${target}"]`)
          || document.querySelector(`#${CSS.escape(target)}, [aria-label*="${CSS.escape(target)}" i]`)
      if (!element) throw new Error(`The visible ${target} section is not available on this page.`)
      if (toolName === 'scroll_to_element') {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
        for (let attempt = 0; attempt < 30; attempt += 1) {
          const bounds = element.getBoundingClientRect()
          if (bounds.top >= -1 && bounds.top < window.innerHeight) break
          await new Promise((resolve) => window.setTimeout(resolve, 16))
        }
        const bounds = element.getBoundingClientRect()
        if (bounds.top < -1 || bounds.top >= window.innerHeight) throw new Error(`The ${target} section did not enter the visible page area.`)
        return createToolSuccess(target, 'scrolled-to-element', { target, top: bounds.top })
      }
      const direction = args.direction || 'down'
      const amount = Math.min(2400, Math.max(100, Number(args.amount) || 600))
      const usePage = element === document.documentElement
        || element === document.body
        || element.scrollHeight <= element.clientHeight + 2
      const before = usePage ? window.scrollY : element.scrollTop
      const maxScroll = Math.max(0, usePage
        ? document.documentElement.scrollHeight - window.innerHeight
        : element.scrollHeight - element.clientHeight)
      const scrollTarget = direction === 'top'
        ? 0
        : direction === 'bottom'
          ? maxScroll
          : before + (direction === 'up' ? -amount : amount)
      const behavior = direction === 'top' || direction === 'bottom' ? 'auto' : 'smooth'
      if (usePage) window.scrollTo({ top: scrollTarget, behavior })
      else element.scrollTo({ top: scrollTarget, behavior })
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const position = usePage ? window.scrollY : element.scrollTop
        const reachedBoundary = direction === 'top'
          ? position <= 1
          : direction === 'bottom'
            ? position >= maxScroll - 2
            : false
        if (reachedBoundary || (direction !== 'top' && direction !== 'bottom' && Math.abs(position - before) >= 1)) break
        await new Promise((resolve) => window.setTimeout(resolve, 16))
      }
      const after = usePage ? window.scrollY : element.scrollTop
      const atBoundary = (direction === 'top' && after <= 1)
        || (direction === 'bottom' && after >= maxScroll - 2)
      if (Math.abs(after - before) < 1 && !atBoundary) throw new Error(`The ${target} section did not move when the scroll was requested.`)
      return createToolSuccess(target, 'scrolled', { target, direction, moved: after - before, atBoundary })
    }

    if (toolName === 'click_visible_action') {
      if (args.action === 'open_reviews') navigate(`${location.pathname}${location.search}#reviews`)
      else {
        let response = null
        window.dispatchEvent(new CustomEvent('alpha-matx-site-action', { detail: { action: args.action, respond: (value) => { response = value } } }))
        await new Promise((resolve) => window.requestAnimationFrame(resolve))
        if (!response?.success) throw new Error(response?.reason || 'That visible action is not supported.')
        return createToolSuccess(args.action, response.resultingState || 'clicked', response)
      }
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      return createToolSuccess(args.action, 'clicked', {})
    }

    if (toolName === 'select_dropdown_option' || toolName === 'change_sort' || toolName === 'apply_filter' || toolName === 'filter_products' || toolName === 'sort_products') {
      if (toolName === 'apply_filter' || toolName === 'filter_products') {
        const params = buildCatalogSearchParams(args)
        const nextLocation = `${location.pathname}${params.toString() ? `?${params.toString()}` : ''}${location.hash}`
        navigate(nextLocation)
        const resultingState = await waitForAppRoute(nextLocation)
        return createToolSuccess('product-listing', 'filtered', { filters: args, resultingState })
      }
      const action = toolName === 'select_dropdown_option' ? args.control : 'sort'
      const value = toolName === 'select_dropdown_option' ? args.value : args.sort
      let response = null
      window.dispatchEvent(new CustomEvent('alpha-matx-grid-action', {
        detail: { action, value, respond: (valueResult) => { response = valueResult } },
      }))
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      if (!response?.success) throw new Error(response?.reason || 'That product control is not available on this page.')
      return createToolSuccess('product-listing', 'updated', { sort: value, category: value, ...response })
    }

    if (toolName === 'open_accordion') {
      const target = args.target === 'reviews' ? 'reviews' : 'product-information'
      const element = document.getElementById(target)
      if (!element) throw new Error(`The ${target} section is not available on this page.`)
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return createToolSuccess(target, 'opened', {})
    }

    if (toolName === 'select_product_variant') {
      let response = null
      window.dispatchEvent(new CustomEvent('alpha-matx-select-product-variant', {
        detail: { ...args, respond: (value) => { response = value } },
      }))
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      if (!response?.applied) throw new Error(response?.reason || 'That product variant could not be selected.')
      return createToolSuccess('product-variant', 'selected', response)
    }

    if (toolName === 'get_product_details' || toolName === 'open_product' || toolName === 'get_product_variants' || toolName === 'get_related_products' || toolName === 'check_availability') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug.trim() : readCurrentProductSlug(location.pathname)
      if (!productSlug) throw new Error('Open or select a product first.')
      const product = await apiRequest(`/products/${encodeURIComponent(productSlug)}`)
      if (toolName === 'get_product_details' || toolName === 'check_availability') {
        return createToolSuccess(product.name, 'read', {
          slug: product.slug,
          price: product.price,
          stock: product.stock,
          available: product.stock > 0,
          sizes: product.sizes || [],
          colors: (product.colors || []).filter((color) => color.isAvailable !== false).map((color) => color.name),
          description: product.description,
        })
      }
      if (toolName === 'get_product_variants') {
        return createToolSuccess(product.name, 'read', {
          sizes: product.sizes || [],
          colors: (product.colors || []).filter((color) => color.isAvailable !== false).map((color) => ({ name: color.name, hex: color.hex })),
          stock: product.stock,
        })
      }
      if (toolName === 'get_related_products') {
        const related = (await apiRequest(`/products?category=${encodeURIComponent(product.category)}&inStock=true`))
          .filter((item) => item.slug !== product.slug)
          .slice(0, 6)
        appendShoppingResult(related.length ? `Found ${related.length} related product${related.length === 1 ? '' : 's'}.` : 'No related products were found.', related)
        return createToolSuccess(product.category, 'related-products-listed', { products: related })
      }
    }

    if (toolName === 'buy_now') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug.trim() : ''
      if (!productSlug) throw new Error('Specify the product for Buy Now.')
      const product = await apiRequest(`/products/${encodeURIComponent(productSlug)}`)
      const availableSizes = (product.sizes || []).filter(Boolean)
      const availableColors = (product.colors || []).filter((color) => color.isAvailable !== false)
      if (availableSizes.length && !args.size) throw new Error(`Choose a size for ${product.name}. Available sizes: ${availableSizes.join(', ')}.`)
      if (availableColors.length && !args.color) throw new Error(`Choose a color for ${product.name}.`)
      const quantity = Number(args.quantity) || 1
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Error('Choose a quantity from 1 to 20.')
      const checkoutParams = new URLSearchParams({ product: product.slug, quantity: String(quantity) })
      if (args.size) checkoutParams.set('size', String(args.size))
      if (args.color) checkoutParams.set('color', String(args.color))
      const checkoutPath = `/checkout?${checkoutParams.toString()}`
      navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
      const resultingState = await waitForAppRoute(checkoutPath)
      return createToolSuccess(product.name, 'buy-now-checkout-opened', { path: checkoutPath, resultingState, requiresSignIn: !user })
    }

    if (toolName === 'get_best_selling_products' || toolName === 'get_trending_products' || toolName === 'get_new_arrivals' || toolName === 'get_featured_products') {
      const params = buildCatalogSearchParams(args)
      const endpoint = toolName === 'get_best_selling_products'
        ? '/products/top-selling'
        : toolName === 'get_trending_products'
          ? '/products/trending'
          : '/products'
      if (toolName === 'get_featured_products') params.set('featured', 'true')
      if (toolName === 'get_new_arrivals') params.set('sort', 'newest')
      const matches = (await apiRequest(`${endpoint}${params.toString() ? `?${params.toString()}` : ''}`)).slice(0, Math.min(24, Math.max(1, Number(args.limit) || 6)))
      if (toolName === 'get_best_selling_products' || toolName === 'get_trending_products') {
        const route = toolName === 'get_best_selling_products' ? '/top-selling' : '/trending'
        navigate(route)
        await waitForAppRoute(route)
      } else if (toolName === 'get_new_arrivals') {
        navigate('/new-arrivals')
        await waitForAppRoute('/new-arrivals')
      } else if (toolName === 'get_featured_products') {
        navigate('/featured')
        await waitForAppRoute('/featured')
      }
      appendShoppingResult(matches.length
        ? `Found ${matches.length} real catalog product${matches.length === 1 ? '' : 's'} for this view.`
        : 'No qualifying products were found in the live catalog.', matches)
      return createToolSuccess(toolName, 'catalog-listing-ready', { count: matches.length, products: matches })
    }

    if (toolName === 'get_products_by_category') {
      const departments = await apiRequest('/products/categories')
      const category = args.category || args.department || ''
      const resolved = resolveCatalogCategory(departments, category, args.department || '')
      if (resolved?.type === 'ambiguous') {
        throw new Error(`That category matches multiple departments: ${resolved.matches.map((match) => match.department.name).join(', ')}. Specify one department.`)
      }
      if (resolved?.path) navigate(resolved.path)
      else throw new Error('That department or category is not available.')
      const resultingState = await waitForAppRoute(resolved.path)
      const params = buildCatalogSearchParams({ ...args, category: resolved.subcategory?.name || '', department: resolved.department?.slug || '' })
      const matches = (await apiRequest(`/products${params.toString() ? `?${params.toString()}` : ''}`)).slice(0, 6)
      appendShoppingResult(`Found ${matches.length} product${matches.length === 1 ? '' : 's'} in this live category.`, matches)
      return createToolSuccess(category, 'category-listing-ready', { path: resolved.path, resultingState, count: matches.length, products: matches })
    }

    if (toolName === 'draft_complaint') {
      const draft = {
        category: args.category || 'general_support',
        productSlug: typeof args.productSlug === 'string' ? args.productSlug : readCurrentProductSlug(location.pathname),
        orderNumber: typeof args.orderNumber === 'string' ? args.orderNumber : '',
        details: typeof args.details === 'string' ? args.details.trim() : '',
        name: typeof args.name === 'string' ? args.name.trim() : '',
        email: typeof args.email === 'string' ? args.email.trim() : '',
        phoneNumber: typeof args.phoneNumber === 'string' ? args.phoneNumber.trim() : '',
      }
      if (!draft.details) throw new Error('Tell me what problem occurred so I can draft the complaint.')
      setPendingComplaintDraft(draft)
      appendShoppingResult(`Complaint draft prepared. It still needs your explicit confirmation before submission.`)
      return createToolSuccess('complaint-draft', 'drafted-awaiting-confirmation', draft)
    }

    if (toolName === 'submit_complaint') {
      if (!pendingComplaintDraft?.details) throw new Error('Draft a complaint first and review it before submission.')
      const name = pendingComplaintDraft.name || user?.name?.trim() || ''
      const email = pendingComplaintDraft.email || user?.email?.trim() || ''
      const phoneNumber = pendingComplaintDraft.phoneNumber || ''
      if (!name || !email) throw new Error('Sign in with a valid name and email, or provide your name and email in the complaint form, before submission.')
      let productName = ''
      if (pendingComplaintDraft.productSlug) {
        const product = await apiRequest(`/products/${encodeURIComponent(pendingComplaintDraft.productSlug)}`)
        productName = product.name
      }
      const categoryLabels = {
        wrong_product: 'Wrong product received',
        damaged_product: 'Damaged product',
        incorrect_size: 'Incorrect size',
        poor_quality: 'Poor quality',
        late_delivery: 'Late delivery',
        missing_item: 'Missing item',
        refund_request: 'Refund request',
        exchange_request: 'Exchange request',
        order_cancellation: 'Order cancellation',
        general_support: 'General customer support',
      }
      const subject = categoryLabels[pendingComplaintDraft.category] || 'General customer support'
      const data = await apiRequest('/complaints', {
        method: 'POST',
        body: {
          name,
          email,
          phoneNumber,
          orderNumber: pendingComplaintDraft.orderNumber,
          subject: productName ? `${subject}: ${productName}` : subject,
          message: pendingComplaintDraft.details,
        },
      })
      setPendingComplaintDraft(null)
      appendShoppingResult(data.message)
      return createToolSuccess('complaint', 'submitted', { message: data.message, notifications: data.notifications })
    }

    if (toolName === 'draft_review') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug : readCurrentProductSlug(location.pathname)
      const comment = typeof args.comment === 'string' ? args.comment.trim() : ''
      if (!productSlug || !comment) throw new Error('Select a product and provide the review text you want to draft.')
      const rating = Number.isInteger(args.rating) ? Math.min(5, Math.max(1, args.rating)) : 0
      setPendingReviewDraft({ productSlug, rating, comment })
      appendShoppingResult('Product review draft prepared. It will not be submitted until you confirm and eligibility is verified.')
      return createToolSuccess('review-draft', 'drafted-awaiting-confirmation', { rating, comment })
    }

    if (toolName === 'submit_review') {
      if (!pendingReviewDraft) throw new Error('Draft a review first and confirm it before submission.')
      if (!user) throw new Error('Sign in to submit a product review.')
      if (!pendingReviewDraft.rating) throw new Error('Choose a rating from 1 to 5 in the review draft.')
      const product = await apiRequest(`/products/${encodeURIComponent(pendingReviewDraft.productSlug)}`)
      const orders = await apiRequest('/orders/mine', { auth: true })
      const deliveredOrder = orders.find((order) => (
        order.status === 'delivered'
        && order.items.some((item) => String(item.product?._id || item.product) === String(product._id))
      ))
      if (!deliveredOrder) throw new Error('This review cannot be submitted because no delivered order for this product was verified.')
      const data = await apiRequest('/reviews', {
        method: 'POST',
        auth: true,
        body: {
          productId: product._id,
          orderId: deliveredOrder._id,
          rating: pendingReviewDraft.rating,
          comment: pendingReviewDraft.comment,
        },
      })
      setPendingReviewDraft(null)
      appendShoppingResult(data.message)
      return createToolSuccess('review', 'submitted', { message: data.message })
    }

    if (toolName === 'search_products') {
      const query = typeof args.query === 'string' ? args.query.trim() : ''
      const searchParams = new URLSearchParams()
      if (query) searchParams.set('search', query.slice(0, 120))
      for (const key of ['category', 'department']) {
        if (typeof args[key] === 'string' && args[key].trim()) searchParams.set(key, args[key].trim().slice(0, 80))
      }
      for (const key of ['minPrice', 'maxPrice']) {
        const value = Number(args[key])
        if (Number.isFinite(value) && value >= 0) searchParams.set(key, String(value))
      }
      const result = await apiRequest(`/products?${searchParams.toString()}`)
      const matches = result.filter((product) => (
        (!args.size || product.sizes?.some((size) => size.toLowerCase() === String(args.size).toLowerCase()))
        && (!args.color || product.colors?.some((color) => (
          color.isAvailable !== false && color.name.toLowerCase() === String(args.color).toLowerCase()
        )))
        && (args.inStock !== true || product.stock > 0)
      )).slice(0, 6)
      const message = matches.length
        ? `Found ${matches.length} matching product${matches.length === 1 ? '' : 's'}.`
        : 'No products matched those filters.'
      appendShoppingResult(message, matches)
      return {
        count: matches.length,
        products: matches.map(({ name, slug, price, stock, sizes, colors }) => ({
          name, slug, price, stock, sizes, colors: colors?.filter((color) => color.isAvailable !== false).map(({ name: colorName }) => colorName) || [],
        })),
      }
    }

    if (toolName === 'open_product') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug.trim() : ''
      if (!productSlug) throw new Error('Choose a product from the current catalog results first.')
      const product = await apiRequest(`/products/${encodeURIComponent(productSlug)}`)
      const params = new URLSearchParams()
      if (typeof args.size === 'string' && args.size.trim()) params.set('size', args.size.trim())
      if (typeof args.color === 'string' && args.color.trim()) params.set('color', args.color.trim())
      const quantity = Number(args.quantity)
      if (Number.isInteger(quantity) && quantity > 0) params.set('quantity', String(Math.min(20, quantity)))
      const variantQuery = params.toString()
      const destination = `/products/${encodeURIComponent(product.slug)}${variantQuery ? `?${variantQuery}` : ''}`
      navigate(destination)
      const resultingState = await waitForAppRoute(destination)
      return createToolSuccess(product.name, 'opened', { opened: true, slug: product.slug, path: destination, resultingState })
    }

    if (toolName === 'add_to_cart') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug.trim() : ''
      if (!productSlug) throw new Error('Choose a product from the current catalog results first.')
      const product = await apiRequest(`/products/${encodeURIComponent(productSlug)}`)
      const quantity = Number.isInteger(args.quantity) ? Math.min(20, Math.max(1, args.quantity)) : 1
      const requestedSize = typeof args.size === 'string' ? args.size.trim() : ''
      const requestedColor = typeof args.color === 'string' ? args.color.trim() : ''
      const size = product.sizes?.find((value) => value.toLowerCase() === requestedSize.toLowerCase()) || ''
      const color = product.colors?.find((value) => (
        value.isAvailable !== false && value.name.toLowerCase() === requestedColor.toLowerCase()
      )) || null
      const result = addToCart(product, quantity, color, size)
      if (!result.added) throw new Error(result.message)
      appendShoppingResult(result.message)
      return { added: true, message: result.message }
    }

    if (toolName === 'get_cart') {
      const lines = cartItems.map(({ product, quantity, size, color }) => ({
        name: product.name,
        slug: product.slug,
        quantity,
        size: size || '',
        color: color?.name || '',
        price: product.price,
      }))
      const message = lines.length
        ? `Your cart has ${lines.reduce((total, line) => total + line.quantity, 0)} item(s) across ${lines.length} product line(s).`
        : 'Your cart is empty.'
      appendShoppingResult(message)
      return { itemCount: lines.reduce((total, line) => total + line.quantity, 0), lines }
    }

    if (toolName === 'update_cart_quantity' || toolName === 'remove_from_cart') {
      const productSlug = typeof args.productSlug === 'string' ? args.productSlug.trim() : ''
      const requestedSize = typeof args.size === 'string' ? args.size.trim().toLowerCase() : ''
      const requestedColor = typeof args.color === 'string' ? args.color.trim().toLowerCase() : ''
      const matchingLines = cartItems.filter(({ product, size, color }) => (
        product.slug === productSlug
        && (!requestedSize || (size || '').toLowerCase() === requestedSize)
        && (!requestedColor || (color?.name || '').toLowerCase() === requestedColor)
      ))
      if (matchingLines.length !== 1) {
        throw new Error(matchingLines.length
          ? 'That product has multiple cart variants. Specify the size and color to change the correct line.'
          : 'That product variant is not in your cart.')
      }
      const [{ product, size, color, quantity: currentQuantity }] = matchingLines
      if (toolName === 'remove_from_cart') {
        removeFromCart(product._id, color?.name || '', size || '')
        const message = `${product.name} was removed from your cart.`
        appendShoppingResult(message)
        return { removed: true, message }
      }
      const nextQuantity = Number(args.quantity)
      if (!Number.isInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > 20) {
        throw new Error('Choose a cart quantity from 1 to 20.')
      }
      const freshProduct = await apiRequest(`/products/${encodeURIComponent(product.slug)}`)
      const otherVariantQuantity = cartItems
        .filter((item) => item.product._id === product._id && item !== matchingLines[0])
        .reduce((total, item) => total + item.quantity, 0)
      if (nextQuantity + otherVariantQuantity > freshProduct.stock) {
        throw new Error(`Only ${Math.max(0, freshProduct.stock - otherVariantQuantity)} item(s) remain in stock.`)
      }
      setQuantity(product._id, color?.name || '', size || '', nextQuantity, freshProduct.stock)
      const message = `${product.name} quantity updated from ${currentQuantity} to ${nextQuantity}.`
      appendShoppingResult(message)
      return { updated: true, quantity: nextQuantity, message }
    }

    if (toolName === 'navigate_store') {
      const destinations = {
        home: '/',
        shop: '/#shop',
        cart: '/cart',
        checkout: '/checkout?cart=1',
        orders: '/orders',
        favorites: '/favorites',
        contact: '/contact',
        guides: '/guides',
        'top-selling': '/top-selling',
        trending: '/trending',
        'new-arrivals': '/new-arrivals',
        featured: '/featured',
        'hot-sale': '/hot-sale',
        'most-recommended': '/most-recommended',
      }
      const destination = Object.hasOwn(destinations, args.destination) ? destinations[args.destination] : ''
      if (!destination) throw new Error('That store page is not available.')
      navigate(destination)
      const resultingState = await waitForAppRoute(destination)
      return createToolSuccess(args.destination, 'navigated', { path: destination, resultingState })
    }

    if (toolName === 'fill_checkout_fields') {
      if (location.pathname !== '/checkout') throw new Error('Open checkout before filling shipping details.')
      const limits = { fullName: 100, phone: 30, address: 300, city: 80, postalCode: 20 }
      const fields = Object.fromEntries(Object.entries(limits).flatMap(([key, maxLength]) => {
        const value = typeof args[key] === 'string' ? args[key].trim().slice(0, maxLength) : ''
        return value ? [[key, value]] : []
      }))
      if (!Object.keys(fields).length) throw new Error('Provide at least one shipping field value.')
      const result = await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('Checkout fields did not become ready.')), 5000)
        window.dispatchEvent(new CustomEvent('alpha-matx-fill-checkout', {
          detail: {
            fields,
            respond: (response) => {
              window.clearTimeout(timeout)
              resolve(response)
            },
          },
        }))
      })
      if (!result?.applied) throw new Error('Checkout could not confirm that the shipping fields were filled.')
      const message = `Filled the checkout ${result.fields.join(', ')} fields. Review them before placing your order.`
      appendShoppingResult(message)
      return createToolSuccess('checkout-shipping-fields', 'filled', {
        filled: result.fields,
        resultingState: result.resultingState,
        orderSubmitted: false,
      })
    }

    if (toolName === 'review_checkout') {
      if (location.pathname !== '/checkout') throw new Error('Open checkout before reviewing the order.')
      let result = null
      window.dispatchEvent(new CustomEvent('alpha-matx-review-checkout', {
        detail: { respond: (response) => { result = response } },
      }))
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      if (!result?.success) throw new Error('Checkout review is unavailable.')
      return createToolSuccess('checkout', 'reviewed', {
        orderSubmitted: false,
        resultingState: result.resultingState,
      })
    }

    if (toolName === 'update_profile') {
      if (!user) throw new Error('Sign in before changing profile settings.')
      if (location.pathname !== '/settings/profile') {
        navigate('/settings/profile')
        await waitForAppRoute('/settings/profile')
      }
      const fields = Object.fromEntries(['name', 'username'].flatMap((key) => (
        typeof args[key] === 'string' && args[key].trim() ? [[key, args[key].trim()]] : []
      )))
      if (!Object.keys(fields).length) throw new Error('Provide a profile name or username to update.')
      const result = await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('Profile settings did not become ready.')), 5000)
        const handleReady = () => {
          window.removeEventListener('alpha-matx-profile-ready', handleReady)
          window.dispatchEvent(new CustomEvent('alpha-matx-update-profile', {
            detail: {
              fields,
              respond: (response) => {
                window.clearTimeout(timeout)
                resolve(response)
              },
            },
          }))
        }
        if (document.querySelector('[data-alpha-matx-profile-ready="true"]')) {
          handleReady()
        } else {
          window.addEventListener('alpha-matx-profile-ready', handleReady, { once: true })
        }
      })
      if (!result?.applied) throw new Error(result?.reason || 'The profile fields could not be applied.')
      return createToolSuccess('profile-settings', 'updated-react-state', {
        fields: result.fields,
        resultingState: result.resultingState,
        saved: true,
      })
    }

    throw new Error(`The shopping tool "${toolName}" is not supported.`)
  }

  const executeShoppingTool = async (toolName, args = {}) => {
    const label = getTaskLabel(toolName, args)
    setTaskActivity({ phase: 'running', label, context: '' })
    try {
      const result = await executeShoppingToolImplementation(toolName, args)
      const structuredResult = result?.success === true
        ? result
        : createToolSuccess(
          result?.affectedResource || toolName,
          result?.resultingState || 'completed',
          result && typeof result === 'object' ? result : { value: result },
        )
      setTaskActivity({
        phase: 'completed',
        label: 'Action complete',
        context: String(structuredResult.affectedResource || ''),
      })
      return structuredResult
    } catch (toolError) {
      const reason = toolError instanceof Error ? toolError.message : 'The requested website action failed.'
      setError(reason)
      setTaskActivity({ phase: 'failed', label: 'Action failed', context: reason })
      return {
        success: false,
        failure: true,
        reason,
        affectedResource: toolName,
        resultingState: null,
      }
    }
  }

  const startGeminiLiveSession = async () => {
    if (!liveVoiceRef.current || !openRef.current || liveVoiceStartingRef.current || liveVoiceClientRef.current) return
    liveVoiceStartingRef.current = true
    liveTranscriptMessageRefs.current = { userId: '', assistantId: '', lastRole: '' }
    liveTranscriptTextRefs.current = { user: '', assistant: '' }
    setLiveAgentStatus('thinking')
    setVoiceMessage('Connecting to Gemini Live…')
    try {
      const authToken = localStorage.getItem('ecommerce-token')
      const response = await fetch(`${API_URL}/ai/live-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          voice: geminiVoice,
          responseLanguage: speechLanguage,
          currentProductSlug: readCurrentProductSlug(location.pathname),
          currentPathname: location.pathname,
          recentProductSlugs: [...new Set(messages.flatMap((entry) => (
            entry.role === 'assistant'
              ? [...(entry.products || []), ...(entry.relatedProducts || [])].map((product) => product.slug)
              : []
          )).filter(Boolean))].slice(-6),
          cartContext: cartItems.map(({ product, quantity, size, color }) => ({
            slug: product.slug,
            name: product.name,
            quantity,
            size: size || '',
            color: color?.name || '',
          })),
        }),
      })
      const tokenData = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(tokenData.message || 'Gemini Live could not be started.')
      if (!liveVoiceRef.current || !openRef.current) return

      const { startGeminiLiveVoice } = await import('../lib/geminiLiveVoice')
      const client = await startGeminiLiveVoice({
        ...tokenData,
        responseLanguage: speechLanguage,
        onStatus: (status) => {
          if (!liveVoiceRef.current) return
          setLiveAgentStatus(status)
          setIsSpeaking(status === 'speaking')
          setVoiceMessage(status === 'speaking' ? 'Gemini is speaking…' : 'Listening…')
        },
        onTranscript: addLiveTranscript,
        onDevanagariTranscript: async (transcript) => {
          try {
            const token = localStorage.getItem('ecommerce-token')
            const response = await fetch(`${API_URL}/ai/correct-live-transcript`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({ transcript, responseLanguage: speechLanguage }),
            })
            const data = await response.json().catch(() => ({}))
            if (response.ok && typeof data.transcript === 'string' && data.transcript.trim()) {
              addLiveTranscript('user', data.transcript.trim())
            }
          } catch (correctionError) {
            console.warn('Live transcript script correction failed.', correctionError)
          }
        },
        onToolCall: executeShoppingTool,
        onUserActivity: (active) => {
          markUserSpeechActivity(active)
          if (active && (speechActiveRef.current || speechQueueActiveRef.current || conversationBusyRef.current)) {
            interruptForBargeIn()
          }
          if (active) setVoiceMessage('Listening…')
        },
        onError: (messageText) => {
          setError(messageText)
          setVoiceMessage(messageText)
          setLiveAgentStatus('idle')
        },
      })
      if (!liveVoiceRef.current || !openRef.current) {
        await client.close()
        return
      }
      liveVoiceClientRef.current = client
      setLiveAgentStatus('listening')
      setVoiceMessage('Live voice is ready. Speak naturally…')
    } catch (connectionError) {
      if (liveVoiceRef.current) {
        const messageText = connectionError.name === 'NotAllowedError'
          ? 'Allow microphone access for this site, then restart live voice.'
          : connectionError.message || 'Gemini Live could not connect.'
        setError(messageText)
        setVoiceMessage(messageText)
        setLiveAgentStatus('idle')
      }
    } finally {
      liveVoiceStartingRef.current = false
    }
  }

  const stopLiveVoiceSession = () => {
    const client = liveVoiceClientRef.current
    liveVoiceClientRef.current = null
    if (client) {
      void client.close().catch((closeError) => {
        console.warn('Gemini Live session could not close cleanly.', closeError)
      })
    }
    markUserSpeechActivity(false)
  }

  const startLiveVoiceCapture = () => {
    if (liveVoiceRef.current && openRef.current) void startGeminiLiveSession()
  }

  useEffect(() => {
    startLiveVoiceCaptureRef.current = startLiveVoiceCapture
    stopLiveVoiceCaptureRef.current = stopLiveVoiceSession
  })

  useEffect(() => {
    if (!open || !isAdmin) return undefined
    let active = true
    apiRequest('/ai/admin/briefing-summary', { auth: true })
      .then((summary) => {
        if (active) setAdminBriefingSummary(summary)
      })
      .catch(() => {
        if (active) setAdminBriefingSummary(null)
      })
    return () => { active = false }
  }, [open, isAdmin])

  useEffect(() => {
    if (!activeChatActionId) return undefined
    const dismissChatActions = (event) => {
      if (!event.target.closest?.('.alpha-agent-history-item')) setActiveChatActionId('')
    }
    document.addEventListener('pointerdown', dismissChatActions)
    return () => document.removeEventListener('pointerdown', dismissChatActions)
  }, [activeChatActionId])

  const speak = (text) => {
    if (!voiceEnabledRef.current || !text?.trim()) return
    const replyText = enforceRomanUrduScript(text, speechLanguage).trim()
    if (!replyText) return
    if (speechActiveRef.current) {
      speechQueueRef.current.push(replyText)
      speechQueueActiveRef.current = true
      return
    }
    speechQueueActiveRef.current = true
    stopSpeechPlayback()
    speechActiveRef.current = true
    setIsSpeaking(true)
    setLiveAgentStatus('speaking')
    const language = getSpeechLocale(replyText, speechLanguage)
    const requestId = speechRequestIdRef.current
    const requestController = new AbortController()
    speechFetchControllerRef.current = requestController
    setVoiceMessage(liveVoiceRef.current ? 'Gemini voice is preparing…' : '')

    const finishSpeech = (playbackError = '') => {
      if (requestId !== speechRequestIdRef.current || !speechActiveRef.current) return
      speechFetchControllerRef.current = null
      speechAudioRef.current = null
      if (speechAudioUrlRef.current) URL.revokeObjectURL(speechAudioUrlRef.current)
      speechAudioUrlRef.current = ''
      speechActiveRef.current = false
      if (playbackError) {
        clearSpeechQueue()
      } else {
        const nextSpeech = speechQueueRef.current.shift()
        if (nextSpeech) {
          window.setTimeout(() => speakRef.current?.(nextSpeech), 0)
          return
        }
        speechQueueActiveRef.current = false
      }
      setIsSpeaking(false)
      if (playbackError) {
        setVoiceMessage(playbackError)
      } else if (liveVoiceRef.current) {
        setVoiceMessage('')
      }
      if (!conversationBusyRef.current) turnLockRef.current = false
      setLiveAgentStatus(conversationBusyRef.current
        ? 'thinking'
        : liveVoiceRef.current ? 'listening' : 'idle')
    }

    const playGeminiAudio = async (hasRetried = false) => {
      try {
        const token = localStorage.getItem('ecommerce-token')
        const speechPath = isAdmin ? '/ai/admin/speech' : '/ai/speech'
        const response = await fetch(`${API_URL}${speechPath}`, {
          method: 'POST',
          signal: requestController.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ text: replyText, voice: geminiVoice, language }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          const requestError = new Error(data.message || 'Gemini voice could not be generated.')
          requestError.status = response.status
          requestError.retryAfter = response.headers.get('Retry-After')
          throw requestError
        }
        if (!data.audio || typeof data.audio !== 'string') {
          throw new Error('Gemini returned no speech audio.')
        }
        if (requestController.signal.aborted || requestId !== speechRequestIdRef.current) return

        const audioBytes = Uint8Array.from(atob(data.audio), (character) => character.charCodeAt(0))
        const audioUrl = URL.createObjectURL(new Blob([audioBytes], { type: data.mimeType || 'audio/wav' }))
        speechAudioUrlRef.current = audioUrl
        const audio = new Audio(audioUrl)
        audio.preload = 'auto'
        speechAudioRef.current = audio
        audio.onended = () => finishSpeech()
        audio.onerror = () => finishSpeech('Gemini voice playback failed. Please try again.')
        setIsSpeaking(true)
        setLiveAgentStatus('speaking')
        setVoiceMessage(liveVoiceRef.current ? 'Speaking with Gemini voice…' : '')
        await audio.play()
      } catch (speechError) {
        if (requestController.signal.aborted || requestId !== speechRequestIdRef.current) return
        const retryAfter = Number(speechError.retryAfter)
        if (
          !hasRetried
          && [429, 503].includes(speechError.status)
          && Number.isFinite(retryAfter)
          && retryAfter > 0
        ) {
          const waitSeconds = Math.ceil(retryAfter)
          if (waitSeconds <= 60) {
            setIsSpeaking(false)
            setLiveAgentStatus('thinking')
            setVoiceMessage(`Gemini voice is busy. Retrying in ${waitSeconds}s…`)
            window.setTimeout(() => {
              if (!requestController.signal.aborted && requestId === speechRequestIdRef.current) {
                void playGeminiAudio(true)
              }
            }, waitSeconds * 1000)
            return
          }
          finishSpeech(`Gemini voice is rate-limited. Try again in ${waitSeconds} seconds.`)
          return
        }
        finishSpeech(speechError.message || 'Gemini voice could not be played. Please try again.')
      }
    }

    void playGeminiAudio()
  }
  const enqueueSpeech = (text) => {
    if (!voiceEnabledRef.current || !text?.trim()) return
    if (speechActiveRef.current || speechQueueActiveRef.current) {
      speechQueueRef.current.push(text.trim())
      speechQueueActiveRef.current = true
      return
    }
    speechQueueActiveRef.current = true
    speakRef.current?.(text)
  }
  const queueStreamingSpeech = (text, flush = false) => {
    if (!voiceEnabledRef.current) return
    const { chunks, remainder } = extractSpeechChunks(
      `${streamingSpeechBufferRef.current}${text}`,
      flush,
    )
    streamingSpeechBufferRef.current = remainder
    chunks.forEach((chunk) => enqueueSpeech(chunk))
  }
  useEffect(() => {
    speakRef.current = speak
    openRef.current = open
  })

  useEffect(() => () => {
    liveVoiceRef.current = false
    speechActiveRef.current = false
    clearSpeechQueue()
    window.clearTimeout(chatLongPressTimerRef.current)
    abortControllerRef.current?.abort()
    stopSpeechPlayback()
    stopLiveVoiceCaptureRef.current?.()
  }, [liveVoiceRef])

  useEffect(() => {
    if (!isAdmin) {
      seenAdminRequestIdsRef.current = new Set()
      seenAdminOrderIdsRef.current = new Set()
      seenAdminSellerIdsRef.current = new Set()
      return undefined
    }

    let active = true
    let initialized = false
    const refreshRequests = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const activity = await apiRequest('/ai/admin/pending-activity', { auth: true })
        if (!active) return
        const products = activity.products || []
        const knownIds = seenAdminRequestIdsRef.current
        const knownOrderIds = seenAdminOrderIdsRef.current
        const knownSellerIds = seenAdminSellerIdsRef.current
        const newRequests = initialized
          ? products.filter((product) => !knownIds.has(product._id))
          : []
        const pendingOrders = activity.pendingOrders || []
        const newOrders = initialized
          ? pendingOrders.filter((order) => !knownOrderIds.has(order._id))
          : []
        const sellers = activity.newSellerAccounts || []
        const newSellers = initialized
          ? sellers.filter((seller) => !knownSellerIds.has(seller._id))
          : []
        seenAdminRequestIdsRef.current = new Set(products.map((product) => product._id))
        seenAdminOrderIdsRef.current = new Set(pendingOrders.map((order) => order._id))
        seenAdminSellerIdsRef.current = new Set(sellers.map((seller) => seller._id))
        if (!initialized && products.length) {
          setMessages((current) => [...current, {
            id: `${Date.now()}-pending-initial`,
            role: 'assistant',
            content: `${products.length} seller product ${products.length === 1 ? 'request is' : 'requests are'} waiting for review. Ask me to check the requests.`,
            pendingRequests: products,
          }])
          setAdminUnreadCount(products.length)
        }
        const alerts = [
          ...newRequests.map((product) => `New seller product request: ${product.name}.`),
          ...newOrders.map((order) => `New order ${order.orderNumber} is awaiting payment review.`),
          ...newSellers.map((seller) => `New seller account: ${seller.name}.`),
        ]
        if (alerts.length) {
          const notice = alerts.join(' ')
          setMessages((current) => [...current, {
            id: `${Date.now()}-pending-new`,
            role: 'assistant',
            content: `${notice} Ask me to check any of these.`,
            pendingRequests: newRequests,
          }])
          setAdminUnreadCount((count) => count + alerts.length)
          speakRef.current?.(notice)
        }
        initialized = true
      } catch (requestError) {
        if (active) setError(requestError.message)
      }
    }

    refreshRequests()
    const timer = window.setInterval(refreshRequests, 60000)
    document.addEventListener('visibilitychange', refreshRequests)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshRequests)
    }
  }, [isAdmin])

  const executeAction = async (action, products = []) => {
    if (!action || action.type === 'none') return
    if (action.type === 'shopping_tool') {
      return executeShoppingTool(action.toolName, action.arguments || {})
    }
    if (action.type === 'update_order_status' && isAdmin) {
      if (action.status === 'cancelled' && !window.confirm(`Cancel order ${action.order.orderNumber}?`)) return
      const data = await apiRequest(`/ai/admin/orders/${encodeURIComponent(action.order._id)}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status: action.status },
      })
      setMessages((current) => current.map((entry) => (
        entry.action?.type === 'review_order_next_step' && entry.action.order?._id === action.order._id
          ? { ...entry, action: { type: 'none' } }
          : entry
      )))
      setMessages((current) => [...current, { id: `${Date.now()}-order-status`, role: 'assistant', content: data.message }])
      window.dispatchEvent(new CustomEvent('alpha-matx-order-updated'))
      return data
    }
    if (action.type === 'resolve_complaint' && isAdmin) {
      const data = await apiRequest(`/ai/admin/complaints/${encodeURIComponent(action.complaint._id)}/resolve`, {
        method: 'POST',
        auth: true,
        body: {},
      })
      setMessages((current) => [...current, { id: `${Date.now()}-complaint-resolved`, role: 'assistant', content: data.message }])
      window.dispatchEvent(new CustomEvent('alpha-matx-complaint-updated'))
      return data
    }
    if (action.type === 'daily_summary' && isAdmin) {
      const data = await apiRequest('/ai/admin/activity/daily', { auth: true })
      const summary = `${data.totalActions} agent actions today. ${Object.entries(data.counts).map(([type, count]) => `${count} ${type}`).join(', ') || 'No actions recorded.'}`
      setMessages((current) => [...current, { id: `${Date.now()}-daily-summary`, role: 'assistant', content: summary }])
      speak(summary)
      return data
    }
    if (action.type === 'undo_last_action' && isAdmin) {
      if (!window.confirm('Undo the last reversible agent action?')) return
      const data = await apiRequest('/ai/admin/activity/undo', { method: 'POST', auth: true, body: {} })
      setMessages((current) => [...current, { id: `${Date.now()}-undo`, role: 'assistant', content: data.message }])
      window.dispatchEvent(new CustomEvent('alpha-matx-agent-action-undone'))
      return data
    }
    if (action.type === 'draft_payment_reminders' && isAdmin) {
      const data = await apiRequest('/ai/admin/payment-reminders/draft', { method: 'POST', auth: true, body: {} })
      setMessages((current) => [...current, {
        id: `${Date.now()}-reminders`,
        role: 'assistant',
        content: data.reminders.length
          ? `${data.reminders.length} overdue payment reminder draft(s) are ready.`
          : 'No unpaid orders older than two hours were found.',
        reminders: data.reminders,
      }])
      return data
    }
    if (action.type === 'check_payment_slip' && isAdmin) {
      const data = await apiRequest(`/ai/admin/orders/${encodeURIComponent(action.order._id)}/payment-slip/check`, {
        method: 'POST',
        auth: true,
        body: {},
      })
      setMessages((current) => [...current, { id: `${Date.now()}-slip-check`, role: 'assistant', content: data.message || data.analysis?.summary || 'Payment slip check completed.' }])
      return data
    }
    if (action.type === 'approve_seller_account' && isAdmin) {
      const data = await apiRequest(`/ai/admin/sellers/${encodeURIComponent(action.seller._id)}/approved`, {
        method: 'PATCH',
        auth: true,
        body: {},
      })
      setMessages((current) => [...current, { id: `${Date.now()}-seller-approved`, role: 'assistant', content: data.message }])
      window.dispatchEvent(new CustomEvent('alpha-matx-seller-updated'))
      return data
    }
    if (action.type === 'reject_seller_account' && isAdmin) {
      if (!window.confirm(`Reject seller account "${action.seller.name}"?`)) return
      const reason = window.prompt('Enter a clear rejection reason:')
      if (!reason?.trim()) return
      const data = await apiRequest(`/ai/admin/sellers/${encodeURIComponent(action.seller._id)}/rejected`, {
        method: 'PATCH',
        auth: true,
        body: { reason: reason.trim() },
      })
      setMessages((current) => [...current, { id: `${Date.now()}-seller-rejected`, role: 'assistant', content: data.message }])
      window.dispatchEvent(new CustomEvent('alpha-matx-seller-updated'))
      return data
    }
    if (action.type === 'search_products') return { products }
    if (action.type === 'open_product') {
      return executeShoppingTool('open_product', action)
    }
    if (action.type === 'navigate_store') {
      return executeShoppingTool('navigate_store', { destination: action.destination })
    }
    if (action.type === 'cart_operation') {
      const toolName = action.operation === 'remove'
        ? 'remove_from_cart'
        : action.operation === 'update_quantity'
          ? 'update_cart_quantity'
          : 'get_cart'
      return executeShoppingTool(toolName, action)
    }
    if (action.type === 'fill_checkout_fields') {
      return executeShoppingTool('fill_checkout_fields', action.fields)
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
        return await executeShoppingTool('add_to_cart', {
          productSlug: action.productSlug,
          quantity: action.quantity,
          size: action.size,
          color: action.color?.name || '',
        })
      } catch (requestError) {
        setError(requestError.message)
      }
    }
    if (action.type === 'seller_product_draft' && isSeller) {
      setPendingSellerDraft({
        ...action.productDraft,
        departments: action.departments || [],
      })
      return
    }
    if (action.type === 'approve_seller_product' && isAdmin) {
      const { product } = action
      const data = await apiRequest(`/ai/admin/products/${encodeURIComponent(product._id)}/approved`, {
        method: 'PATCH',
        auth: true,
        body: { status: 'approved' },
      })
      seenAdminRequestIdsRef.current.delete(product._id)
      window.dispatchEvent(new CustomEvent('alpha-matx-product-updated'))
      setMessages((current) => [...current, {
        id: `${Date.now()}-approval`,
        role: 'assistant',
        content: data.message,
      }])
      return data
    }
    if (action.type === 'confirm_payment' && isAdmin) {
      const { order } = action
      if (!order?._id || order.paymentStatus === 'paid') return
      const data = await apiRequest(`/ai/admin/orders/${encodeURIComponent(order._id)}/confirm-payment`, {
        method: 'PATCH',
        auth: true,
        body: {},
      })
      window.dispatchEvent(new CustomEvent('alpha-matx-order-updated'))
      setMessages((current) => [...current, {
        id: `${Date.now()}-payment-confirmed`,
        role: 'assistant',
        content: data.message,
      }])
      return data
    }
  }

  const submitSellerProductDraft = async (draft) => {
    const department = draft.departments?.find(({ slug }) => slug === draft.department)
    const isComplete = draft.name.trim()
      && draft.description.trim()
      && department?.subcategories.some(({ name }) => name === draft.category)
      && Number.isFinite(Number(draft.price))
      && Number(draft.price) > 0
      && Number.isInteger(Number(draft.stock))
      && Number(draft.stock) >= 0
      && draft.imageUrl
    if (!isComplete) {
      setError('Complete the product name, description, category, price, stock, and real product photo before confirming.')
      return null
    }

    const { departments: _departments, ...productDraft } = draft
    const data = await apiRequest('/products/seller', {
      method: 'POST',
      auth: true,
      body: {
        ...productDraft,
        price: Number(productDraft.price),
        stock: Number(productDraft.stock),
      },
    })
    setPendingSellerDraft(null)
    setError('')
    setMessages((current) => [...current, {
      id: `${Date.now()}-seller-product`,
      role: 'assistant',
      content: data.message,
    }])
    window.dispatchEvent(new CustomEvent('alpha-matx-product-updated'))
    return data
  }

  const confirmAction = async (action) => {
    setBusy(true)
    setError('')
    try {
      const result = await executeAction(action)
      if (result?.message) speak(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const sendMessage = async (event, submittedMessage = '') => {
    event?.preventDefault()
    const content = normalizeTranscript(submittedMessage || message)
    if (!content || turnLockRef.current || conversationBusyRef.current || busy) return
    const cooldownSeconds = Math.ceil((rateLimitedUntilRef.current - Date.now()) / 1000)
    if (cooldownSeconds > 0) {
      const cooldownMessage = `The assistant is busy. Please try again in ${cooldownSeconds} seconds.`
      setError(cooldownMessage)
      setVoiceMessage(`Please wait ${cooldownSeconds}s before trying again.`)
      setLiveAgentStatus(liveVoiceRef.current ? 'listening' : 'idle')
      return
    }
    streamingSpeechBufferRef.current = ''
    setMessage('')
    setError('')
    setVoiceMessage('')
    conversationBusyRef.current = true
    turnLockRef.current = true
    setLiveAgentStatus('thinking')
    const romanUrduMode = speechLanguage === 'roman-urdu'
      || (speechLanguage === 'auto' && isRomanUrduText(content))
    abortControllerRef.current?.abort()
    const requestController = new AbortController()
    abortControllerRef.current = requestController
    const history = messages
      .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
      .slice(-4)
      .map(({ role, content: entryContent }) => ({ role, content: entryContent }))
    setMessages((current) => [...current, { id: `${Date.now()}-user`, role: 'user', content }])
    setBusy(true)
    let assistantId = ''
    const localAdminSection = isAdmin ? getLocalAdminSection(content) : ''
    const localSellerSection = isSeller ? getLocalSellerSection(content) : ''
    try {
      if (isAdmin && localAdminSection) {
        const section = adminSections[localAdminSection]
        navigate(`/admin?section=${encodeURIComponent(section)}`)
        const response = `Opened the ${localAdminSection.replace('-', ' ')} section.`
        appendShoppingResult(response)
        speak(response)
        setBusy(false)
        conversationBusyRef.current = false
        turnLockRef.current = false
        return
      }
      if (isSeller && localSellerSection) {
        navigate(`/seller${localSellerSection === 'overview' ? '' : `?section=${encodeURIComponent(localSellerSection)}`}`)
        const response = `Opened the seller ${localSellerSection.replace(/([A-Z])/g, ' $1').toLower()} section.`
        appendShoppingResult(response)
        speak(response)
        setBusy(false)
        conversationBusyRef.current = false
        turnLockRef.current = false
        return
      }
      if (isAdmin) {
        const orderCommand = resolveAdminOrderCommand(content)
        if (orderCommand) {
          const orders = await apiRequest(
            `/orders/admin?orderNumber=${encodeURIComponent(orderCommand.orderNumber.toUpperCase())}`,
            { auth: true, signal: requestController.signal },
          )
          const matches = orders.filter((order) => (
            order.orderNumber.toLowerCase() === orderCommand.orderNumber.toLowerCase()
          ))
          if (matches.length !== 1) {
            const response = matches.length
              ? `I found multiple orders numbered ${orderCommand.orderNumber}. Please check the order number in the dashboard.`
              : `I couldn't find order ${orderCommand.orderNumber} in the admin order list.`
            appendShoppingResult(response)
            speak(response)
            return
          }
          const foundOrder = matches[0]
          const order = {
            _id: foundOrder._id,
            orderNumber: foundOrder.orderNumber,
            total: foundOrder.total,
            currency: foundOrder.currency || 'PKR',
            status: foundOrder.status,
            paymentStatus: foundOrder.paymentStatus,
            paymentMethod: foundOrder.paymentMethod,
            paymentReference: foundOrder.paymentReference || '',
            customerName: foundOrder.user?.name || 'Customer',
            items: (foundOrder.items || []).map((item) => item.name).filter(Boolean),
          }
          if (order.paymentStatus === 'paid') {
            const nextStatus = getNextOrderStatus(order.status)
            const targetStatus = orderCommand.requestedStatus || (orderCommand.nextStep ? 'processing' : null)
            const alreadyAtTarget = targetStatus === order.status
            const orderProgress = ['pending', 'confirmed', 'processing', 'shipped', 'delivered']
            const targetIsBehind = targetStatus
              && orderProgress.includes(targetStatus)
              && orderProgress.indexOf(targetStatus) < orderProgress.indexOf(order.status)
            const canAdvance = Boolean(
              targetStatus
              && nextStatus
              && !alreadyAtTarget
              && !targetIsBehind
              && ['processing', 'shipped', 'delivered'].includes(targetStatus)
              && ['pending', 'confirmed', 'processing', 'shipped'].includes(order.status),
            )
            const response = romanUrduMode
              ? `Order ${order.orderNumber} ki payment system mein Paid hai aur order status ${order.status} hai.`
              : `Order ${order.orderNumber} is marked paid in the system and its current status is ${order.status}.`
            const statusMessage = alreadyAtTarget
              ? (romanUrduMode ? ` Order pehle se ${targetStatus} hai.` : ` The order is already ${targetStatus}.`)
              : targetIsBehind
                ? (romanUrduMode
                  ? ` Order ${targetStatus} se aagay ja chuka hai; pichlay status par wapas nahi kiya.`
                  : ` The order is already beyond ${targetStatus}; I won't move it backwards.`)
                : canAdvance
                  ? (romanUrduMode
                    ? ` Aap ne ${targetStatus} kaha; agla valid step ${nextStatus} hai. Neeche confirm karein.`
                    : ` You requested ${targetStatus}; the next valid step is ${nextStatus}. Confirm below.`)
                  : ''
            const message = statusMessage || ((orderCommand.nextStep || targetStatus) && !nextStatus
              ? (romanUrduMode ? ' Is order ka koi agla status step nahi hai.' : ' This order has no further status step.')
              : '')
            setMessages((current) => [...current, {
              id: `${Date.now()}-admin-order-check`,
              role: 'assistant',
              content: `${response}${message}`,
              ...(canAdvance ? {
                action: {
                  type: 'review_order_next_step',
                  order,
                  status: nextStatus,
                  requestedStatus: targetStatus,
                },
              } : {}),
            }])
            speak(`${response}${message}`)
            return
          }
          const response = romanUrduMode
            ? `Order ${order.orderNumber} ki payment abhi system mein ${order.paymentStatus || 'unpaid'} hai. Transaction verify karne ke baad hi payment confirm karein.`
            : `Order ${order.orderNumber} is still marked ${order.paymentStatus || 'unpaid'}. Verify the transaction before confirming payment.`
          setMessages((current) => [...current, {
            id: `${Date.now()}-admin-order-check`,
            role: 'assistant',
            content: response,
            ...(orderCommand.paymentCheck && isExplicitPaymentConfirmation(content) ? { action: { type: 'confirm_payment', order } } : {}),
          }])
          speak(response)
          return
        }
      }
      if (isAdmin && /(?:sale|discount|ڈسکاؤنٹ).*(\d{1,3})\s*(?:percent|%|فیصد)|(\d{1,3})\s*(?:percent|%|فیصد).*(?:sale|discount)/i.test(content)) {
        const percentMatch = content.match(/(\d{1,3})\s*(?:percent|%|فیصد)/i)
        const percent = percentMatch ? Number(percentMatch[1]) : 0
        const productSlug = readCurrentProductSlug(location.pathname)
        if (productSlug && percent >= 1 && percent <= 100) {
          const product = await apiRequest(`/products/${encodeURIComponent(productSlug)}`)
          const now = new Date()
          const ends = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
          const data = await apiRequest('/sales/admin', {
            method: 'POST',
            auth: true,
            body: {
              productId: product._id,
              discountPercent: percent,
              startsAt: now.toISOString(),
              endsAt: ends.toISOString(),
            },
          })
          const response = data.message || `${percent}% sale was scheduled for ${product.name}.`
          appendShoppingResult(response)
          speak(response)
          return
        }
      }
      if (isAdmin) {
        const shouldResolveEdit = /(?:edit|update|open|manage|change|restock|stock|inventory|quantity|qty|تبدیل|اپڈیٹ|ایڈٹ|اسٹاک|مقدار)/i.test(content)
        if (shouldResolveEdit) {
          const products = await apiRequest('/products/admin', { auth: true })
          const editRequest = resolveAdminProductEditRequest(content, products)
          if (editRequest?.product) {
            window.dispatchEvent(new CustomEvent('alpha-matx-admin-product-edit', {
              detail: {
                productId: editRequest.product._id,
                productSlug: editRequest.product.slug,
                productName: editRequest.product.name,
                stock: editRequest.stock,
              },
            }))
            const response = editRequest.stock !== null
              ? `Opening ${editRequest.product.name} so you can review the stock change to ${editRequest.stock} before saving.`
              : `Opening ${editRequest.product.name} in the admin product editor.`
            appendShoppingResult(response)
            speak(response)
            return
          }
          if (editRequest) {
            const clarification = editRequest.ambiguous
              ? 'I found multiple products with that name. Please include the seller or another detail so I open the right one.'
              : 'Please say the exact product name you want to edit; I will not guess from the visible product list.'
            appendShoppingResult(clarification)
            speak(clarification)
            return
          }
        }
      }
      if (/^(.+?)\s+(?:ko|ka|ki)\s+(?:quantity|qty)\s+(\d{1,2})\s*(?:kar|karo|set|do)?$/i.test(content)
        || /(?:quantity|qty)\s+(\d{1,2}).*(?:kar|karo|set|do)/i.test(content)) {
        const quantityMatch = content.match(/(\d{1,2})/)
        const quantity = quantityMatch ? Number(quantityMatch[1]) : 0
        if (quantity >= 1 && quantity <= 20) {
          const productSlug = readCurrentProductSlug(location.pathname)
          if (productSlug) {
            const cartLine = cartItems.find(({ product }) => product.slug === productSlug)
            if (cartLine) {
              await executeShoppingTool('update_cart_quantity', { productSlug, quantity, size: cartLine.size, color: cartLine.color?.name })
              appendShoppingResult(`Quantity changed to ${quantity}.`)
              return
            }
          }
        }
      }
      if (isSeller && pendingSellerDraft && isAffirmativeConfirmation(content)) {
        const result = await submitSellerProductDraft(pendingSellerDraft)
        if (result) speak(result.message)
        return
      }
      if (isExplicitNavigationCommand(content)) {
        let navigation = resolveExplicitNavigationCommand(content)
        if (!navigation) {
          const departments = await apiRequest('/products/categories', { signal: requestController.signal })
          navigation = resolveExplicitNavigationCommand(content, departments)
        }
        if (!navigation && /\b(?:open|show|product|detail)\b|(?:کھولو|دکھاؤ|پروڈکٹ)/i.test(content)) {
          const searchText = content
            .replace(/\b(?:open|show|please|the|product|details?|ko|karo|kar do|dikhao|kholo|khol do)\b/gi, ' ')
            .replace(/[۔!?.,]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
          if (searchText) {
            const matches = await apiRequest(`/products?search=${encodeURIComponent(searchText.slice(0, 120))}`, { signal: requestController.signal })
            if (matches.length === 1) navigation = { toolName: 'open_product', args: { productSlug: matches[0].slug } }
          }
        }
        if (navigation?.ambiguous) {
          const options = navigation.ambiguous
            .map(({ category, department }) => `${category} (${department})`)
            .join(' or ')
          const clarification = `I found more than one match. Which one do you mean: ${options}?`
          appendShoppingResult(clarification)
          speak(clarification)
          return
        }
        if (navigation?.toolName) {
          const result = await executeShoppingTool(navigation.toolName, navigation.args)
          const response = result.success
            ? result.resultingState === 'navigated-back'
              ? 'Returned to the previous page.'
              : `Opened ${result.affectedResource}.`
            : `I couldn't complete that navigation: ${result.reason}`
          appendShoppingResult(response)
          speak(response)
          return
        }
      }
      assistantId = `${Date.now()}-assistant-stream`

      const token = localStorage.getItem('ecommerce-token')
      const response = await fetch(`${API_URL}/ai/chat/stream`, {
        method: 'POST',
        signal: requestController.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: romanUrduMode
            ? `[Reply briefly in natural Roman Urdu using Latin letters only. Never use Urdu or Devanagari script.]\n${content}`
            : content,
          history,
          responseLanguage: speechLanguage,
          currentProductSlug: readCurrentProductSlug(location.pathname),
          currentPathname: location.pathname,
          recentProductSlugs: [...new Set(messages.flatMap((entry) => (
            entry.role === 'assistant'
              ? [...(entry.products || []), ...(entry.relatedProducts || [])].map((product) => product.slug)
              : []
          )).filter(Boolean))].slice(-6),
          cartContext: cartItems.map(({ product, quantity, size, color }) => ({
            slug: product.slug,
            name: product.name,
            quantity,
            size: size || '',
            color: color?.name || '',
          })),
          ...(isSeller && pendingSellerDraft ? { pendingProductDraft: pendingSellerDraft } : {}),
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        const requestError = new Error(data.message || 'The AI assistant could not complete this request.')
        requestError.status = response.status
        requestError.retryAfter = response.headers.get('Retry-After')
        throw requestError
      }

      if (!response.body) throw new Error('Streaming is not supported by this browser.')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let streamingReply = ''
      let finalData = null
      while (true) {
        const { done, value } = await reader.read()
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done })
        const parsedFrames = parseSseFrames(buffer)
        buffer = parsedFrames.remainder
        for (const frame of parsedFrames.events) {
          if (!frame.data) continue
          const eventData = JSON.parse(frame.data)
          eventData.type ||= frame.event
          if (eventData.type === 'reply') {
            const safeText = romanUrduMode
              ? enforceRomanUrduScript(eventData.text, 'roman-urdu')
              : enforceRomanUrduScript(eventData.text, speechLanguage)
            if (!safeText) continue
            streamingReply += safeText
            queueStreamingSpeech(safeText)
            setMessages((current) => {
              const exists = current.some((entry) => entry.id === assistantId)
              return exists
                ? current.map((entry) => entry.id === assistantId ? { ...entry, content: streamingReply } : entry)
                : [...current, { id: assistantId, role: 'assistant', content: streamingReply }]
            })
          } else if (eventData.type === 'done') {
            finalData = eventData
          } else if (eventData.type === 'error') {
            throw new Error(eventData.message)
          }
        }
        if (done) break
      }
      if (!finalData) throw new Error('The AI assistant returned no final response.')

      const data = finalData
      data.reply = romanUrduMode
        ? conciseRomanUrduReply(enforceRomanUrduScript(data.reply || streamingReply, 'roman-urdu'))
        : enforceRomanUrduScript(data.reply || streamingReply, speechLanguage)
      if (!data.reply.trim()) {
        throw new Error('Gemini did not return a readable reply. Please ask again.')
      }
      if (streamingReply.trim()) {
        queueStreamingSpeech('', true)
      } else {
        enqueueSpeech(data.reply)
      }
      const approveImmediately = data.action?.type === 'approve_seller_product' && isExplicitApproval(content)
      const confirmPaymentImmediately = data.action?.type === 'confirm_payment'
        && isExplicitPaymentConfirmation(content)
      const approveSellerImmediately = data.action?.type === 'approve_seller_account' && isExplicitApproval(content)
      const rejectSellerImmediately = data.action?.type === 'reject_seller_account'
        && /\b(?:reject|radd|reject kar do|رد کرو|مسترد)\b/i.test(content)
      const assistantMessage = {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: data.reply,
        products: data.products || [],
        relatedProducts: data.relatedProducts || [],
        action: approveImmediately || confirmPaymentImmediately || approveSellerImmediately || rejectSellerImmediately ? { type: 'none' } : data.action,
        recommendedSize: data.recommendedSize || '',
        pendingRequests: data.pendingRequests || [],
        pendingOrders: data.pendingOrders || [],
      }
      setMessages((current) => {
        const exists = current.some((entry) => entry.id === assistantId)
        return exists
          ? current.map((entry) => (
            entry.id === assistantId
              ? { ...assistantMessage, id: assistantId, content: data.reply || streamingReply }
              : entry
          ))
          : [...current, { ...assistantMessage, id: assistantId, content: data.reply || streamingReply }]
      })
      setBusy(false)
      if (localAdminSection) {
        navigate(`/admin?section=${encodeURIComponent(adminSections[localAdminSection])}`)
      }
      if (data.action?.type === 'approve_seller_product' && !approveImmediately) {
        setError('For safety, say “approve” with the product name or use the confirmation button.')
      } else if (data.action?.type === 'approve_seller_account' && !approveSellerImmediately) {
        setError('For safety, explicitly approve the seller account or use the confirmation button.')
      } else if (data.action?.type === 'reject_seller_account' && !rejectSellerImmediately) {
        setError('For safety, explicitly reject the seller account and provide a reason.')
      } else {
        if (data.action?.type === 'confirm_payment' && !confirmPaymentImmediately) {
          setError('Payment remains unchanged. Confirm it only after checking the payment evidence.')
        } else {
          await executeAction(data.action, data.products || [])
        }
      }
    } catch (requestError) {
      if (requestError.name === 'AbortError') {
        clearSpeechQueue()
        if (assistantId) setMessages((current) => current.filter((entry) => entry.id !== assistantId))
      } else if (requestError.status === 429) {
        const retryAfter = Number(requestError.retryAfter)
        const waitSeconds = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.ceil(retryAfter)
          : 30
        rateLimitedUntilRef.current = Date.now() + waitSeconds * 1000
        const rateLimitMessage = `The assistant is busy. Please try again in ${waitSeconds} seconds.`
        setError(rateLimitMessage)
        setVoiceMessage(`Please wait ${waitSeconds}s before trying again.`)
      } else {
        setError(requestError.message)
      }
    } finally {
      if (abortControllerRef.current === requestController) {
        abortControllerRef.current = null
        conversationBusyRef.current = false
        setBusy(false)
        if (!speechActiveRef.current) turnLockRef.current = false
        setLiveAgentStatus(speechActiveRef.current
          ? 'speaking'
          : liveVoiceRef.current ? 'listening' : 'idle')
        inputRef.current?.focus()
      }
    }
  }
  useEffect(() => {
    sendMessageRef.current = sendMessage
  })

  const addVariantProduct = async (assistantMessage, size, color) => {
    const action = assistantMessage.action
    try {
      await executeShoppingTool('add_to_cart', {
        productSlug: action.productSlug,
        quantity: 1,
        size,
        color,
      })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const toggleLiveVoice = () => {
    if (liveVoiceRef.current) {
      liveVoiceRef.current = false
      setLiveVoice(false)
      setLiveMuted(false)
      speechActiveRef.current = false
      setIsSpeaking(false)
      clearSpeechQueue()
      markUserSpeechActivity(false)
      stopSpeechPlayback()
      stopLiveVoiceCaptureRef.current?.()
      setLiveAgentStatus('idle')
      setVoiceMessage('Live voice paused.')
      return
    }
    liveVoiceRef.current = true
    setLiveVoice(true)
    setLiveMuted(false)
    setVoiceEnabled(true)
    setLiveAgentStatus('listening')
    setVoiceMessage('Live voice on. Speak naturally; tap again to pause.')
    startLiveVoiceCaptureRef.current?.()
  }

  const toggleLiveMute = () => {
    const nextMuted = !liveMuted
    liveVoiceClientRef.current?.setMuted(nextMuted)
    setLiveMuted(nextMuted)
  }

  const closeAssistant = () => {
    openRef.current = false
    liveVoiceRef.current = false
    speechActiveRef.current = false
    clearSpeechQueue()
    setIsSpeaking(false)
    markUserSpeechActivity(false)
    conversationBusyRef.current = false
    turnLockRef.current = false
    setLiveVoice(false)
    setLiveAgentStatus('idle')
    setOpen(false)
    abortControllerRef.current?.abort()
    stopSpeechPlayback()
    stopLiveVoiceCaptureRef.current?.()
  }

  const toggleAssistant = (event) => {
    launcherToggleEventTimeRef.current = event?.nativeEvent?.timeStamp
      ?? event?.timeStamp
      ?? -1
    if (openRef.current) {
      closeAssistant()
      return
    }
    openRef.current = true
    if (event) setAdminUnreadCount(0)
    setOpen(true)
  }

  useEffect(() => {
    closeAssistantRef.current = closeAssistant
  })

  useEffect(() => {
    if (!open) return undefined

    const handleDocumentClick = (event) => {
      if (displayMode === 'expanded' || displayMode === 'compact') return
      const target = event.target
      const eventPath = event.composedPath?.() || []
      if (
        event.timeStamp === launcherToggleEventTimeRef.current
        || panelRef.current?.contains(target)
        || eventPath.includes(panelRef.current)
        || launcherRef.current?.contains(target)
        || eventPath.includes(launcherRef.current)
      ) return
      closeAssistantRef.current?.()
    }
    const handleDocumentKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeAssistantRef.current?.()
    }

    document.addEventListener('click', handleDocumentClick)
    document.addEventListener('keydown', handleDocumentKeyDown)
    return () => {
      document.removeEventListener('click', handleDocumentClick)
      document.removeEventListener('keydown', handleDocumentKeyDown)
    }
  }, [displayMode, open])

  const startNewChat = () => {
    if (busy) return
    setMenuOpen(false)
    setActiveChatActionId('')
    setRenamingChatId('')
    setMessage('')
    setError('')
    setVoiceMessage('')
    setPendingSellerDraft(null)
    if (!messages.length) return
    const newChat = createChatSession()
    setChatSessions([newChat, ...persistedChatSessions].slice(0, 40))
    setSelectedChatId(newChat.id)
    setMessages([])
  }

  const switchChat = (chatId) => {
    if (busy || chatId === selectedChatId) {
      setMenuOpen(false)
      return
    }
    const selectedChat = persistedChatSessions.find((chat) => chat.id === chatId)
    if (!selectedChat) return
    setSelectedChatId(selectedChat.id)
    setMessages(selectedChat.messages)
    setMessage('')
    setError('')
    setVoiceMessage('')
    setPendingSellerDraft(null)
    setActiveChatActionId('')
    setRenamingChatId('')
    setMenuOpen(false)
  }

  const deleteChat = (chatId) => {
    if (busy) return
    const chatToDelete = persistedChatSessions.find((chat) => chat.id === chatId)
    if (!chatToDelete) return
    if (!window.confirm(`Delete "${chatToDelete.title}" from this device? This cannot be undone.`)) return

    const remainingChats = persistedChatSessions.filter((chat) => chat.id !== chatId)
    if (remainingChats.length === 0) remainingChats.push(createChatSession())
    setChatSessions(remainingChats)
    if (chatId === selectedChatId) {
      const nextChat = remainingChats
        .slice()
        .sort((first, second) => second.updatedAt - first.updatedAt)[0]
      setSelectedChatId(nextChat.id)
      setMessages(nextChat.messages)
      setMessage('')
      setError('')
      setPendingSellerDraft(null)
    }
    setActiveChatActionId('')
    setRenamingChatId('')
    setMenuOpen(false)
  }

  const beginChatRename = (chat) => {
    setRenameChatTitle(chat.title)
    setRenamingChatId(chat.id)
    setActiveChatActionId('')
  }

  const saveChatRename = (chatId) => {
    const title = renameChatTitle.trim()
    if (!title) return
    setChatSessions((current) => current.map((chat) => (
      chat.id === chatId ? { ...chat, title, isRenamed: true } : chat
    )))
    setRenamingChatId('')
    setRenameChatTitle('')
  }

  const exportCurrentChat = () => {
    if (!messages.length) return
    const transcript = messages
      .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
      .map((entry) => `${entry.role === 'user' ? 'Customer' : 'Alpha_MATX'}: ${entry.content}`)
      .join('\n\n')
    const blob = new Blob([transcript], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${(persistedChatSessions.find((chat) => chat.id === selectedChatId)?.title || 'alpha-matx-chat')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'alpha-matx-chat'}.txt`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const clearCurrentChat = () => {
    if (busy || !messages.length) return
    if (!window.confirm('Clear messages in the current chat?')) return
    setMessages([])
    setChatSessions((current) => current.map((chat) => (
      chat.id === selectedChatId ? { ...chat, messages: [], updatedAt: Date.now() } : chat
    )))
  }

  const handleChatTouchStart = (event, chatId) => {
    if (event.touches?.length > 1) return
    window.clearTimeout(chatLongPressTimerRef.current)
    chatLongPressTimerRef.current = window.setTimeout(() => {
      suppressHistoryClickRef.current = true
      window.setTimeout(() => {
        suppressHistoryClickRef.current = false
      }, 400)
      setActiveChatActionId(chatId)
    }, 550)
  }

  const clearChatLongPress = () => {
    window.clearTimeout(chatLongPressTimerRef.current)
  }

  const handleHistorySelect = (chatId) => {
    if (suppressHistoryClickRef.current) {
      suppressHistoryClickRef.current = false
      return
    }
    switchChat(chatId)
  }

  const handleHistoryContextMenu = (event, chatId) => {
    event.preventDefault()
    setActiveChatActionId(chatId)
  }

  const getBriefing = async () => {
    setBusy(true)
    setError('')
    setMenuOpen(false)
    try {
      const data = await apiRequest('/ai/admin/briefing', {
        method: 'POST',
        auth: true,
        body: { language: speechLanguage === 'auto' ? navigator.language || 'en-US' : speechLanguage },
      })
      const content = enforceRomanUrduScript(data.briefing, speechLanguage)
      setMessages((current) => [...current, {
        id: `${Date.now()}-briefing`,
        role: 'assistant',
        content,
      }])
      speak(content)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleSpokenReplies = () => {
    setVoiceEnabled((enabled) => {
      voiceEnabledRef.current = !enabled
      if (enabled) {
        clearSpeechQueue()
        stopSpeechPlayback()
        speechActiveRef.current = false
        setIsSpeaking(false)
        setLiveAgentStatus(liveVoiceRef.current ? 'listening' : 'idle')
      }
      return !enabled
    })
  }

  return (
    <div
      className={`alpha-agent${open ? ' is-open' : ''}${displayMode === 'expanded' ? ' is-expanded' : ''}${displayMode === 'compact' ? ' is-compact' : ''}${isAdmin ? ' is-admin' : ''}`}
      style={{
        '--alpha-agent-viewport-height': viewportSize.height ? `${viewportSize.height}px` : '100dvh',
        '--alpha-agent-viewport-offset-top': `${viewportSize.offsetTop}px`,
      }}
    >
      {open && (
        null
      )}
      {open && (
        <section className="alpha-agent-panel" ref={panelRef} aria-label="Alpha_MATX assistant">
          <header className="alpha-agent-header">
            <span className="alpha-agent-avatar">
              {displayMode === 'compact' ? <AudioLines size={18} /> : <Bot size={19} />}
            </span>
            <div className={displayMode === 'compact' ? 'alpha-agent-compact-activity' : undefined}>
              {displayMode === 'compact' ? (
                <>
                  <span className={`alpha-agent-task-dot${taskActivity.phase === 'running' ? ' is-running' : ''}${taskActivity.phase === 'failed' ? ' is-failed' : ''}`} />
                  <strong>{taskActivity.phase === 'running'
                    ? taskActivity.label
                    : liveVoice ? `Live voice · ${liveAgentStatus}` : taskActivity.label}</strong>
                  <small>{taskActivity.context || (busy ? 'Working…' : 'Chat history saved')}</small>
                </>
              ) : (
                <>
                  <strong>Alpha_MATX</strong>
                  <small>{audience}</small>
                </>
              )}
            </div>
            <div className="alpha-agent-header-actions">
              <button
                type="button"
                className="alpha-agent-menu-button"
                onClick={() => setMenuOpen((isOpen) => !isOpen)}
                aria-expanded={menuOpen}
                aria-label="Assistant settings"
              >
                <Ellipsis size={19} />
              </button>
              {menuOpen && (
                <div className="alpha-agent-menu" role="menu" aria-label="Assistant options">
                  <button type="button" role="menuitem" disabled={busy} onClick={startNewChat}>
                    <MessageSquarePlus size={15} /> New Chat
                  </button>
                  <div className="alpha-agent-history-heading"><History size={14} /> Chat History</div>
                  <div className="alpha-agent-chat-history">
                    {persistedChatSessions
                      .filter((chat) => chat.messages.some((entry) => entry.role === 'user'))
                      .sort((first, second) => second.updatedAt - first.updatedAt)
                      .map((chat) => (
                        <div
                          className={`alpha-agent-history-item${chat.id === selectedChatId ? ' is-selected' : ''}`}
                          key={chat.id}
                          onTouchStart={(event) => handleChatTouchStart(event, chat.id)}
                          onTouchEnd={clearChatLongPress}
                          onTouchMove={clearChatLongPress}
                          onTouchCancel={clearChatLongPress}
                          onContextMenu={(event) => handleHistoryContextMenu(event, chat.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') setActiveChatActionId('')
                          }}
                        >
                          {renamingChatId === chat.id ? (
                            <form
                              className="alpha-agent-history-rename"
                              onSubmit={(event) => {
                                event.preventDefault()
                                saveChatRename(chat.id)
                              }}
                            >
                              <input
                                autoFocus
                                value={renameChatTitle}
                                maxLength={60}
                                aria-label="Chat name"
                                onChange={(event) => setRenameChatTitle(event.target.value)}
                              />
                              <button type="submit" disabled={!renameChatTitle.trim()} aria-label="Save chat name">
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingChatId('')}
                                aria-label="Cancel renaming"
                              >
                                <X size={14} />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="alpha-agent-history-select"
                                disabled={busy}
                                onClick={() => handleHistorySelect(chat.id)}
                                aria-current={chat.id === selectedChatId ? 'true' : undefined}
                              >
                                <span>{chat.title}</span>
                                <small>{chat.updatedAt ? new Date(chat.updatedAt).toLocaleDateString() : 'Saved chat'}</small>
                              </button>
                              <button
                                type="button"
                                className="alpha-agent-history-options"
                                disabled={busy}
                                onClick={() => setActiveChatActionId((current) => current === chat.id ? '' : chat.id)}
                                aria-label={`Chat actions: ${chat.title}`}
                                aria-haspopup="menu"
                                aria-expanded={activeChatActionId === chat.id}
                              >
                                <Ellipsis size={15} />
                              </button>
                              {activeChatActionId === chat.id && (
                                <div className="alpha-agent-history-actions" role="menu" aria-label={`Actions for ${chat.title}`}>
                                  <button type="button" role="menuitem" onClick={() => beginChatRename(chat)}>
                                    <Pencil size={13} /> Rename
                                  </button>
                                  <button type="button" role="menuitem" onClick={() => deleteChat(chat.id)}>
                                    <Trash2 size={13} /> Delete
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    {!persistedChatSessions.some((chat) => chat.messages.some((entry) => entry.role === 'user')) && (
                      <small className="alpha-agent-history-empty">Your saved chats will appear here.</small>
                    )}
                  </div>
                  <button type="button" role="menuitem" disabled={busy || !messages.length} onClick={() => deleteChat(selectedChatId)}>
                    <Trash2 size={15} /> Delete Current Chat
                  </button>
                  <button type="button" role="menuitem" disabled={!messages.length} onClick={exportCurrentChat}>
                    <History size={15} /> Export Chat
                  </button>
                  <button type="button" role="menuitem" disabled={busy || !messages.length} onClick={clearCurrentChat}>
                    <Trash2 size={15} /> Clear Messages
                  </button>
                  <label>
                    <span>Language mode</span>
                    <select value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)}>
                      {speechLanguages.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Gemini voice</span>
                    <select value={geminiVoice} onChange={(event) => {
                      setGeminiVoice(event.target.value)
                      localStorage.setItem('alpha-matx-gemini-voice', event.target.value)
                    }}>
                      {geminiSpeechVoices.map(({ value, label }) => (
                        <option value={value} key={value}>{label}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" role="menuitem" onClick={toggleSpokenReplies}>
                    <Volume2 size={15} /> Voice {voiceEnabled ? 'on' : 'off'}
                  </button>
                  {isAdmin && (
                    <button type="button" role="menuitem" disabled={busy} onClick={getBriefing}>
                      <Sunrise size={15} /> Morning Briefing
                    </button>
                  )}
                </div>
              )}
            </div>
            {displayMode === 'expanded' && (
              <button
                type="button"
                className="alpha-agent-mode-button"
                onClick={() => setDisplayMode('compact')}
                aria-label="Minimize assistant"
                title="Minimize assistant"
              >
                <Minimize2 size={17} />
              </button>
            )}
            {displayMode === 'compact' && (
              <button
                type="button"
                className="alpha-agent-compact-control"
                onClick={liveVoice ? toggleLiveMute : toggleLiveVoice}
                aria-label={liveVoice ? (liveMuted ? 'Unmute live microphone' : 'Mute live microphone') : 'Start live voice'}
                title={liveVoice ? (liveMuted ? 'Unmute microphone' : 'Mute microphone') : 'Start live voice'}
              >
                {liveVoice ? (liveMuted ? <MicOff size={16} /> : <Mic size={16} />) : <AudioLines size={16} />}
              </button>
            )}
            {displayMode === 'compact' && (
              <button
                type="button"
                className="alpha-agent-mode-button"
                onClick={() => setDisplayMode('expanded')}
                aria-label="Expand assistant"
                title="Expand assistant"
              >
                <Maximize2 size={17} />
              </button>
            )}
            <button type="button" className="alpha-agent-close" onClick={closeAssistant} aria-label="Close assistant"><X size={18} /></button>
          </header>
          <div className="alpha-agent-messages" ref={listRef} aria-live="polite">
            {!messages.length && (
              <div className="alpha-agent-welcome">
                <span><Sparkles size={18} /></span>
                <strong>How can I help?</strong>
                <p>Ask in your language about products, shopping, or anything else.</p>
                {isAdmin && adminBriefingSummary && (
                  <div className="alpha-agent-quick-actions">
                    <button type="button" onClick={() => sendMessageRef.current?.(null, 'Seller requests dikhao')}>
                      Sellers {adminBriefingSummary.counts.pendingSellerAccounts || 0}
                    </button>
                    <button type="button" onClick={() => sendMessageRef.current?.(null, 'Seller products dikhao')}>
                      Products {adminBriefingSummary.counts.pendingSellerProducts || 0}
                    </button>
                    <button type="button" onClick={() => sendMessageRef.current?.(null, '2 ghantay se puranay unpaid orders dikhao')}>
                      Unpaid 2h+ {adminBriefingSummary.unpaidOlderThanTwoHours || 0}
                    </button>
                    <button type="button" onClick={() => sendMessageRef.current?.(null, 'Low stock aur top selling products dikhao')}>
                      Low stock {adminBriefingSummary.lowStockProducts?.length || 0}
                    </button>
                  </div>
                )}
                {isAdmin && adminBriefingSummary?.topSellingProducts?.length > 0 && (
                  <p className="alpha-agent-insight-summary">
                    Top seller: {adminBriefingSummary.topSellingProducts[0].name} · {adminBriefingSummary.topSellingProducts[0].unitsSold} units
                  </p>
                )}
              </div>
            )}
            {messages.map((entry) => (
              !entry.content?.trim()
              && !entry.products?.length
              && !entry.relatedProducts?.length
              && !entry.pendingRequests?.length
              && !entry.pendingOrders?.length
              && (!entry.action || entry.action.type === 'none')
                ? null
                :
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
                  <button type="button" className="alpha-agent-coupon" disabled={busy} onClick={() => confirmAction(entry.action)}>
                  <Check size={14} /> Create all-products {entry.action.code} · {entry.action.discountPercent}% coupon
                  </button>
                )}
                {entry.pendingRequests?.length > 0 && isAdmin && (
                  <div className="alpha-agent-pending-list">
                    {entry.pendingRequests.map((product) => (
                      <article className="alpha-agent-pending-item" key={product._id}>
                        {product.imageUrl && <img src={resolveMediaUrl(product.imageUrl)} alt="" />}
                        <div>
                          <strong>{product.name}</strong>
                          <small>{product.seller?.name || 'Seller'}{product.seller?.email ? ` · ${product.seller.email}` : ''}</small>
                          <small>{product.category} · {formatPrice(product.price, 'PKR')} · stock {product.stock} · {formatRequestTime(product.submittedAt)}</small>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => confirmAction({ type: 'approve_seller_product', product })}
                        >
                          <Check size={13} /> Approve
                        </button>
                      </article>
                    ))}
                  </div>
                )}
                {entry.action?.type === 'show_pending_sellers' && isAdmin && (
                  <div className="alpha-agent-pending-list">
                    {entry.action.sellers.map((seller) => (
                      <article className="alpha-agent-pending-item" key={seller._id}>
                        <div>
                          <strong>{seller.name}</strong>
                          <small>{seller.email}{seller.phoneNumber ? ` · ${seller.phoneNumber}` : ''}</small>
                          <small>Pending seller account · {formatRequestTime(seller.createdAt)}</small>
                        </div>
                        <button type="button" disabled={busy} onClick={() => confirmAction({ type: 'approve_seller_account', seller })}>
                          <Check size={13} /> Approve
                        </button>
                        <button type="button" disabled={busy} onClick={() => confirmAction({ type: 'reject_seller_account', seller })}>
                          <X size={13} /> Reject
                        </button>
                      </article>
                    ))}
                  </div>
                )}
                {entry.action?.type === 'approve_seller_product' && isAdmin && (
                  <button type="button" className="alpha-agent-approve" disabled={busy} onClick={() => confirmAction(entry.action)}>
                    <Check size={14} /> Confirm approval · {entry.action.product.name}
                  </button>
                )}
                {['review_order', 'confirm_payment'].includes(entry.action?.type) && isAdmin && (
                  <div className="alpha-agent-order-review">
                    <strong>Order {entry.action.order.orderNumber}</strong>
                    <small>{entry.action.order.customerName} · {formatPrice(entry.action.order.total, entry.action.order.currency)}</small>
                    <small>{entry.action.order.items?.join(', ') || 'Order items unavailable'} · {entry.action.order.paymentMethod} · {entry.action.order.paymentStatus}</small>
                    <small>Payment reference: {entry.action.order.paymentReference || 'Not provided'}. No payment slip image is stored for verification.</small>
                    {entry.action.order.paymentStatus !== 'paid' && (
                      <button type="button" className="alpha-agent-approve" disabled={busy} onClick={() => confirmAction({ type: 'confirm_payment', order: entry.action.order })}>
                        <Check size={14} /> Confirm payment received
                      </button>
                    )}
                  </div>
                )}
                {entry.action?.type === 'review_order_next_step' && isAdmin && (
                  <div className="alpha-agent-order-review">
                    <strong>Order {entry.action.order.orderNumber}</strong>
                    <small>Payment: {entry.action.order.paymentStatus} · Current order status: {entry.action.order.status}</small>
                    <button
                      type="button"
                      className="alpha-agent-approve"
                      disabled={busy}
                      onClick={() => confirmAction({
                        type: 'update_order_status',
                        order: entry.action.order,
                        status: entry.action.status || 'processing',
                      })}
                    >
                      <Check size={14} /> Move to {entry.action.status || 'processing'}
                      {entry.action.requestedStatus && entry.action.requestedStatus !== entry.action.status ? ' first' : ''}
                    </button>
                  </div>
                )}
              </article>
            ))}
            {pendingSellerDraft && isSeller && (
              <SellerProductDraft
                draft={pendingSellerDraft}
                disabled={busy}
                onChange={(key, value) => setPendingSellerDraft((current) => ({ ...current, [key]: value }))}
                onSubmit={async () => {
                  setBusy(true)
                  setError('')
                  try {
                    const result = await submitSellerProductDraft(pendingSellerDraft)
                    if (result) speak(result.message)
                  } catch (requestError) {
                    setError(requestError.message)
                  } finally {
                    setBusy(false)
                  }
                }}
              />
            )}
            {busy && <div className="alpha-agent-thinking"><span /><span /><span /> Thinking…</div>}
            {error && <p className="alpha-agent-error" role="alert">{error}</p>}
          </div>
          {liveVoice && (
            <div className="alpha-agent-live-stage" role="dialog" aria-label="Live voice conversation">
              <div
                className={`alpha-agent-gemini-orb${isUserSpeaking ? ' is-user-speaking' : ''}${isSpeaking ? ' is-speaking' : ''}`}
                aria-live="polite"
                aria-label={isSpeaking ? 'Assistant speaking' : isUserSpeaking ? 'You are speaking' : 'Voice orb idle'}
              >
                <span className="alpha-agent-gemini-core" />
              </div>
              <strong>{liveAgentStatus === 'thinking' ? 'Thinking' : liveAgentStatus === 'speaking' ? 'Speaking' : liveAgentStatus === 'idle' ? 'Paused' : 'Listening'}</strong>
              <small>{voiceMessage || 'Speak naturally…'}</small>
              <button type="button" onClick={toggleLiveVoice} aria-label="Close live voice mode"><X size={16} /></button>
            </div>
          )}
          <form className="alpha-agent-compose" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="alpha-agent-message">Message Alpha_MATX Agent</label>
            <input id="alpha-agent-message" ref={inputRef} value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1200} placeholder="Write a message…" disabled={busy} />
            <button type="button" className={`alpha-agent-live${liveVoice ? ' is-live' : ''}`} onClick={toggleLiveVoice} aria-pressed={liveVoice} aria-label={liveVoice ? 'Stop live voice conversation' : 'Start live voice conversation'} title={liveVoice ? 'Stop live voice' : 'Start live voice'}>
              {liveVoice ? <X size={17} /> : <AudioLines size={17} />}
            </button>
            <button type="submit" disabled={!message.trim() || busy} aria-label="Send message"><Send size={17} /></button>
          </form>
          <small className="alpha-agent-disclaimer">{isSeller ? 'Review listing details before submitting for approval.' : 'AI can make mistakes. Check important information.'}</small>
        </section>
      )}
      <button type="button" ref={launcherRef} className="alpha-agent-launcher" onClick={toggleAssistant} aria-expanded={open} aria-label={open ? 'Close Alpha_MATX Agent' : 'Open Alpha_MATX Agent'}>
        {open ? <ChevronDown size={22} /> : <Sparkles size={23} />}
        {adminUnreadCount > 0 && <span className="alpha-agent-launcher-badge">{adminUnreadCount > 9 ? '9+' : adminUnreadCount}</span>}
      </button>
    </div>
  )
}

const SellerProductDraft = ({ draft, disabled, onChange, onSubmit }) => {
  const department = draft.departments?.find(({ slug }) => slug === draft.department)
  const complete = draft.name.trim()
    && draft.description.trim()
    && department?.subcategories.some(({ name }) => name === draft.category)
    && Number(draft.price) > 0
    && Number.isInteger(Number(draft.stock))
    && Number(draft.stock) >= 0
    && draft.imageUrl

  return (
    <section className="alpha-agent-seller-draft" aria-label="Review seller product draft">
      <header><PackageCheck size={17} /><div><strong>Product draft</strong><small>Check the details; approval is still required.</small></div></header>
      <label>Product name<input value={draft.name} onChange={(event) => onChange('name', event.target.value)} maxLength={140} disabled={disabled} /></label>
      <div className="alpha-agent-draft-grid">
        <label>Department<select value={draft.department} onChange={(event) => { onChange('department', event.target.value); onChange('category', '') }} disabled={disabled}>
          <option value="">Choose department</option>
          {(draft.departments || []).map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}
        </select></label>
        <label>Subcategory<select value={draft.category} onChange={(event) => onChange('category', event.target.value)} disabled={disabled || !department}>
          <option value="">Choose category</option>
          {(department?.subcategories || []).map((item) => <option value={item.name} key={item.slug}>{item.name}</option>)}
        </select></label>
      </div>
      <div className="alpha-agent-draft-grid">
        <label>Price (PKR)<input type="number" min="0.01" step="0.01" value={draft.price} onChange={(event) => onChange('price', event.target.value)} disabled={disabled} /></label>
        <label>Stock<input type="number" min="0" step="1" value={draft.stock} onChange={(event) => onChange('stock', event.target.value)} disabled={disabled} /></label>
      </div>
      <label>Description<textarea value={draft.description} onChange={(event) => onChange('description', event.target.value)} rows={3} maxLength={3000} disabled={disabled} /></label>
      <ImageCropUploader
        value={draft.imageUrl}
        onChange={(imageUrl) => onChange('imageUrl', imageUrl)}
        uploadPath="/products/seller/image"
        label="Product photo"
        required
      />
      <details className="alpha-agent-draft-extra">
        <summary>More listing details</summary>
        <label>Brand<input value={draft.brand} onChange={(event) => onChange('brand', event.target.value)} maxLength={80} disabled={disabled} /></label>
        <label>Material<input value={draft.material} onChange={(event) => onChange('material', event.target.value)} maxLength={160} disabled={disabled} /></label>
        <label>Sizes<input value={(draft.sizes || []).join(', ')} onChange={(event) => onChange('sizes', event.target.value.split(',').map((size) => size.trim()).filter(Boolean))} disabled={disabled} /></label>
      </details>
      <button type="button" className="alpha-agent-submit-draft" disabled={disabled || !complete} onClick={onSubmit}>
        {disabled ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}
        Submit for approval
      </button>
      {!complete && <small className="alpha-agent-draft-hint">Fill in the required details and upload a real product photo before submitting.</small>}
    </section>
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
