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
  MessageSquarePlus,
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
  isAssistantSpeechEcho,
  isNonSpeechTranscript,
  mergeSpeechTranscript,
  normalizeTranscript,
} from '../lib/alphaMatxSpeech'
import ImageCropUploader from './ImageCropUploader'
import { API_URL, apiRequest, formatPrice, resolveMediaUrl } from '../lib/api'

const speechLanguages = [
  { value: 'auto', label: 'Auto' },
  { value: 'roman-urdu', label: 'Roman Urdu' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'en-US', label: 'English' },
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

const getSpeechLocale = (text, selectedLanguage) => {
  if (selectedLanguage === 'roman-urdu') return 'ur-PK'
  if (selectedLanguage === 'hi-IN') return 'hi-IN'
  if (selectedLanguage === 'en-US') return 'en-US'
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
  return navigator.language || 'en-US'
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
  const [open, setOpen] = useState(false)
  return <AlphaMatxAgentPanel
    key={`${user?._id || 'guest'}-${user?.role || ''}-${user?.accountType || ''}`}
    user={user}
    open={open}
    setOpen={setOpen}
  />
}

const AlphaMatxAgentPanel = ({ user, open, setOpen }) => {
  const { addToCart } = useCart()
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
  const [listening, setListening] = useState(false)
  const [liveVoice, setLiveVoice] = useState(false)
  const [liveAgentStatus, setLiveAgentStatus] = useState('idle')
  const [isUserSpeaking, setIsUserSpeaking] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [viewportSize, setViewportSize] = useState(() => ({
    height: typeof window === 'undefined' ? 0 : window.visualViewport?.height || window.innerHeight,
    offsetTop: typeof window === 'undefined' ? 0 : window.visualViewport?.offsetTop || 0,
  }))
  const [pendingSellerDraft, setPendingSellerDraft] = useState(null)
  const [adminUnreadCount, setAdminUnreadCount] = useState(0)
  const [adminBriefingSummary, setAdminBriefingSummary] = useState(null)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const panelRef = useRef(null)
  const launcherRef = useRef(null)
  const speechRecognitionRef = useRef(null)
  const speechSilenceTimerRef = useRef(null)
  const speechTranscriptRef = useRef('')
  const interimTranscriptRef = useRef('')
  const finalizedSpeechResultIndexesRef = useRef(new Set())
  const speechRestartTimerRef = useRef(null)
  const userSpeechSilenceTimerRef = useRef(null)
  const geminiSpeechCaptureRef = useRef({
    stream: null,
    starting: false,
    recorder: null,
    audioContext: null,
    audioSource: null,
    analyser: null,
    frameId: 0,
    silenceTimerId: 0,
    chunks: [],
    sessionId: 0,
    recordingStartedAt: 0,
    lastVoiceAt: 0,
  })
  const geminiTranscriptionControllerRef = useRef(null)
  const abortControllerRef = useRef(null)
  const lastFinalTranscriptRef = useRef({ text: '', time: 0 })
  const lastSentTranscriptRef = useRef({ text: '', time: 0 })
  const nativeAudioRef = useRef(null)
  const nativeAudioUrlRef = useRef('')
  const speechQueueRef = useRef([])
  const speechQueueActiveRef = useRef(false)
  const streamingSpeechBufferRef = useRef('')
  const speechFetchControllerRef = useRef(null)
  const speechRequestIdRef = useRef(0)
  const assistantSpeechEndedAtRef = useRef(0)
  const sendMessageRef = useRef(null)
  const startListeningRef = useRef(null)
  const startGeminiSpeechCaptureRef = useRef(null)
  const stopGeminiSpeechCaptureRef = useRef(null)
  const speakRef = useRef(null)
  const isLiveRef = useRef(false)
  const liveVoiceRef = isLiveRef
  const conversationBusyRef = useRef(false)
  const turnLockRef = useRef(false)
  const speechActiveRef = useRef(false)
  const speechStartPendingRef = useRef(false)
  const assistantSpeechTextRef = useRef('')
  const recognitionErrorRef = useRef(false)
  const recognitionNetworkFailureCountRef = useRef(0)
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

  const stopNativeSpeech = () => {
    speechRequestIdRef.current += 1
    speechFetchControllerRef.current?.abort()
    speechFetchControllerRef.current = null
    nativeAudioRef.current?.pause()
    if (nativeAudioRef.current) nativeAudioRef.current.currentTime = 0
    if (nativeAudioRef.current) {
      nativeAudioRef.current.removeAttribute('src')
      nativeAudioRef.current.load()
    }
    nativeAudioRef.current = null
    if (nativeAudioUrlRef.current) URL.revokeObjectURL(nativeAudioUrlRef.current)
    nativeAudioUrlRef.current = ''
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
    if (speechActiveRef.current) stopNativeSpeech()
    clearSpeechQueue()
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    conversationBusyRef.current = false
    turnLockRef.current = false
    speechActiveRef.current = false
    speechStartPendingRef.current = false
    setIsSpeaking(false)
    setBusy(false)
    setListening(true)
    setLiveAgentStatus('listening')
    setVoiceMessage('Interrupted. Listening…')
  }

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, busy, open])

  const persistedChatSessions = useMemo(() => {
    const safeMessages = messages
      .filter((entry) => ['user', 'assistant'].includes(entry.role) && typeof entry.content === 'string')
      .map(({ id, role, content }) => ({ id, role, content }))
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

  const markUserSpeechActivity = (active, decayMs = 0) => {
    window.clearTimeout(userSpeechSilenceTimerRef.current)
    setIsUserSpeaking(active)
    if (active && decayMs > 0) {
      userSpeechSilenceTimerRef.current = window.setTimeout(() => {
        setIsUserSpeaking(false)
      }, decayMs)
    }
  }

  const stopGeminiSpeechCapture = () => {
    const capture = geminiSpeechCaptureRef.current
    capture.sessionId += 1
    capture.starting = false
    window.cancelAnimationFrame(capture.frameId)
    window.clearTimeout(capture.silenceTimerId)
    geminiTranscriptionControllerRef.current?.abort()
    geminiTranscriptionControllerRef.current = null
    if (capture.recorder) {
      capture.recorder.onstop = null
      if (capture.recorder.state !== 'inactive') capture.recorder.stop()
    }
    capture.recorder = null
    capture.chunks = []
    capture.stream?.getTracks().forEach((track) => track.stop())
    capture.stream = null
    capture.audioSource = null
    capture.analyser = null
    if (capture.audioContext && capture.audioContext.state !== 'closed') {
      capture.audioContext.close().catch((audioError) => {
        console.warn('Gemini microphone audio context could not close.', audioError)
      })
    }
    capture.audioContext = null
    capture.frameId = 0
    capture.silenceTimerId = 0
  }

  const transcribeGeminiSpeech = async (blob, sessionId) => {
    if (blob.size < 1200 || !liveVoiceRef.current) return
    const capture = geminiSpeechCaptureRef.current
    if (capture.sessionId !== sessionId) return
    const cooldownSeconds = Math.ceil((rateLimitedUntilRef.current - Date.now()) / 1000)
    if (cooldownSeconds > 0) {
      setVoiceMessage(`Please wait ${cooldownSeconds}s before trying voice again.`)
      setLiveAgentStatus('listening')
      return
    }
    const controller = new AbortController()
    geminiTranscriptionControllerRef.current = controller
    setVoiceMessage('Gemini is transcribing your voice…')

    try {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
      }
      const response = await fetch(`${API_URL}/ai/transcribe`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audio: btoa(binary),
          mimeType: blob.type.split(';')[0] || 'audio/webm',
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const requestError = new Error(data.message || 'Gemini could not transcribe that voice clip.')
        requestError.status = response.status
        requestError.retryAfter = response.headers.get('Retry-After')
        throw requestError
      }
      if (controller.signal.aborted || capture.sessionId !== sessionId || !liveVoiceRef.current) return

      const transcript = normalizeTranscript(data.transcript || '')
      if (!transcript) {
        setVoiceMessage('I did not catch that. Please speak a little closer to the microphone.')
        setLiveAgentStatus('listening')
        return
      }
      if (isNonSpeechTranscript(transcript)) {
        setVoiceMessage('Listening…')
        setLiveAgentStatus('listening')
        return
      }
      if (isAssistantSpeechEcho(transcript, assistantSpeechTextRef.current)) {
        setVoiceMessage('Listening…')
        setLiveAgentStatus('listening')
        return
      }
      const now = Date.now()
      if (
        lastFinalTranscriptRef.current.text.toLowerCase() === transcript.toLowerCase()
        && now - lastFinalTranscriptRef.current.time < 2500
      ) return
      lastFinalTranscriptRef.current = { text: transcript, time: now }
      setMessage(transcript)
      setVoiceMessage('Heard you. Thinking…')
      setLiveAgentStatus('thinking')
      sendMessageRef.current?.(null, transcript)
    } catch (transcriptionError) {
      if (!controller.signal.aborted && liveVoiceRef.current) {
        if (transcriptionError.status === 429) {
          const retryAfter = Number(transcriptionError.retryAfter)
          const waitSeconds = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.ceil(retryAfter)
            : 30
          rateLimitedUntilRef.current = Date.now() + waitSeconds * 1000
          setError(`The voice assistant is busy. Please try again in ${waitSeconds} seconds.`)
          setVoiceMessage(`Please wait ${waitSeconds}s before trying voice again.`)
          setLiveAgentStatus('listening')
          return
        }
        setError(transcriptionError.message || 'Gemini could not recognize your voice.')
        setVoiceMessage('Gemini voice recognition failed. Please check your connection and try again.')
        setLiveAgentStatus('listening')
      }
    } finally {
      if (geminiTranscriptionControllerRef.current === controller) {
        geminiTranscriptionControllerRef.current = null
      }
    }
  }

  const startGeminiSpeechCapture = async () => {
    const capture = geminiSpeechCaptureRef.current
    if (!liveVoiceRef.current || !openRef.current || capture.stream || capture.starting) return
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setListening(false)
      setLiveAgentStatus('idle')
      setVoiceMessage('This browser does not support microphone recording. Please use a current version of Chrome or Edge.')
      return
    }

    capture.starting = true
    const sessionId = ++capture.sessionId
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (capture.sessionId !== sessionId || !liveVoiceRef.current || !openRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      capture.stream = stream
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext
      if (!AudioContextConstructor) throw new Error('Audio capture is not supported by this browser.')
      const audioContext = new AudioContextConstructor()
      capture.audioContext = audioContext
      await audioContext.resume()
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 1024
      const audioSource = audioContext.createMediaStreamSource(stream)
      audioSource.connect(analyser)
      capture.audioSource = audioSource
      capture.analyser = analyser
      const preferredMimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : ''
      const recorder = new MediaRecorder(stream, preferredMimeType ? { mimeType: preferredMimeType } : undefined)
      capture.recorder = null
      capture.chunks = []
      capture.lastVoiceAt = 0
      setListening(true)
      setLiveAgentStatus('listening')
      setVoiceMessage('Gemini voice input is ready. Speak naturally…')

      const beginRecording = () => {
        if (capture.sessionId !== sessionId || capture.recorder || !liveVoiceRef.current) return
        capture.chunks = []
        capture.recordingStartedAt = Date.now()
        capture.lastVoiceAt = capture.recordingStartedAt
        capture.recorder = recorder
        markUserSpeechActivity(true)
        if (speechActiveRef.current || speechQueueActiveRef.current || conversationBusyRef.current) {
          interruptForBargeIn()
        }
        recorder.start()
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size) capture.chunks.push(event.data)
      }
      recorder.onstop = () => {
        const chunks = capture.chunks
        capture.chunks = []
        if (capture.recorder === recorder) capture.recorder = null
        markUserSpeechActivity(false)
        if (capture.sessionId === sessionId) {
          void transcribeGeminiSpeech(
            new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }),
            sessionId,
          )
        }
      }

      const samples = new Uint8Array(analyser.fftSize)
      const monitorMicrophone = () => {
        if (capture.sessionId !== sessionId || !liveVoiceRef.current) return
        analyser.getByteTimeDomainData(samples)
        const rms = Math.sqrt(samples.reduce((sum, sample) => (
          sum + ((sample - 128) / 128) ** 2
        ), 0) / samples.length)
        const now = Date.now()
        if (rms >= 0.035) {
          capture.lastVoiceAt = now
          window.clearTimeout(capture.silenceTimerId)
          capture.silenceTimerId = 0
          if (!capture.recorder) beginRecording()
        } else if (capture.recorder?.state === 'recording') {
          if (!capture.silenceTimerId) {
            capture.silenceTimerId = window.setTimeout(() => {
              capture.silenceTimerId = 0
              if (capture.recorder?.state === 'recording') capture.recorder.stop()
            }, 700)
          }
        }
        if (
          capture.recorder?.state === 'recording'
          && now - capture.recordingStartedAt >= 12_000
        ) {
          capture.recorder.stop()
        }
        capture.frameId = window.requestAnimationFrame(monitorMicrophone)
      }
      capture.frameId = window.requestAnimationFrame(monitorMicrophone)
    } catch (captureError) {
      if (capture.sessionId !== sessionId) return
      stopGeminiSpeechCapture()
      setListening(false)
      setLiveAgentStatus('idle')
      setVoiceMessage(captureError.name === 'NotAllowedError'
        ? 'Allow microphone access for this site, then restart live voice.'
        : captureError.message || 'Gemini microphone input could not start.')
    } finally {
      if (capture.sessionId === sessionId) capture.starting = false
    }
  }

  useEffect(() => {
    startGeminiSpeechCaptureRef.current = startGeminiSpeechCapture
    stopGeminiSpeechCaptureRef.current = stopGeminiSpeechCapture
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

  const resumeLiveVoice = () => {
    if (
      !liveVoiceRef.current
      || !openRef.current
      || turnLockRef.current
      || conversationBusyRef.current
      || speechActiveRef.current
      || speechRecognitionRef.current
      || geminiSpeechCaptureRef.current.stream
    ) return
    window.setTimeout(() => {
      if (
        liveVoiceRef.current
        && openRef.current
        && !turnLockRef.current
        && !conversationBusyRef.current
        && !speechActiveRef.current
        && !speechRecognitionRef.current
        && !geminiSpeechCaptureRef.current.stream
      ) {
        startListeningRef.current?.(true)
      }
    }, 180)
  }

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
    stopNativeSpeech()
    speechStartPendingRef.current = false
    assistantSpeechTextRef.current = replyText
    assistantSpeechEndedAtRef.current = 0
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
      nativeAudioRef.current = null
      if (nativeAudioUrlRef.current) URL.revokeObjectURL(nativeAudioUrlRef.current)
      nativeAudioUrlRef.current = ''
      speechActiveRef.current = false
      speechStartPendingRef.current = false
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
      assistantSpeechEndedAtRef.current = Date.now()
      setIsSpeaking(false)
      if (playbackError) {
        setError(playbackError)
        setVoiceMessage('Gemini voice playback failed.')
      } else if (liveVoiceRef.current) {
        setVoiceMessage('')
      }
      if (!conversationBusyRef.current) turnLockRef.current = false
      setLiveAgentStatus(conversationBusyRef.current
        ? 'thinking'
        : liveVoiceRef.current ? 'listening' : 'idle')
      resumeLiveVoice()
    }

    const playGeminiAudio = async () => {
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
          throw new Error(data.message || 'Gemini voice could not be generated.')
        }
        if (!data.audio || typeof data.audio !== 'string') {
          throw new Error('Gemini returned no speech audio.')
        }
        if (requestController.signal.aborted || requestId !== speechRequestIdRef.current) return

        const audioBytes = Uint8Array.from(atob(data.audio), (character) => character.charCodeAt(0))
        const audioUrl = URL.createObjectURL(new Blob([audioBytes], { type: data.mimeType || 'audio/wav' }))
        nativeAudioUrlRef.current = audioUrl
        const audio = new Audio(audioUrl)
        audio.preload = 'auto'
        nativeAudioRef.current = audio
        audio.onended = () => finishSpeech()
        audio.onerror = () => finishSpeech('Gemini voice playback failed. Please try again.')
        setVoiceMessage(liveVoiceRef.current ? 'Speaking with Gemini voice…' : '')
        await audio.play()
      } catch (speechError) {
        if (requestController.signal.aborted || requestId !== speechRequestIdRef.current) return
        finishSpeech(speechError.message || 'Gemini voice could not be played. Please try again.')
      }
    }
    playGeminiAudio()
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
    chunks.forEach(enqueueSpeech)
  }
  useEffect(() => {
    speakRef.current = speak
    openRef.current = open
  })

  useEffect(() => () => {
    liveVoiceRef.current = false
    speechActiveRef.current = false
    clearSpeechQueue()
    window.clearTimeout(speechSilenceTimerRef.current)
    window.clearTimeout(speechRestartTimerRef.current)
    window.clearTimeout(userSpeechSilenceTimerRef.current)
    window.clearTimeout(chatLongPressTimerRef.current)
    abortControllerRef.current?.abort()
    stopNativeSpeech()
    speechRecognitionRef.current?.stop()
    stopGeminiSpeechCaptureRef.current?.()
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
        const [data, context] = await Promise.all([
          apiRequest('/ai/admin/pending-products', { auth: true }),
          apiRequest('/ai/admin/context', { auth: true }),
        ])
        if (!active) return
        const products = data.products || []
        const knownIds = seenAdminRequestIdsRef.current
        const knownOrderIds = seenAdminOrderIdsRef.current
        const knownSellerIds = seenAdminSellerIdsRef.current
        const newRequests = initialized
          ? products.filter((product) => !knownIds.has(product._id))
          : []
        const pendingOrders = context.pendingOrders || []
        const newOrders = initialized
          ? pendingOrders.filter((order) => !knownOrderIds.has(order._id))
          : []
        const sellers = context.newSellerAccounts || []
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
    const timer = window.setInterval(refreshRequests, 30000)
    document.addEventListener('visibilitychange', refreshRequests)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshRequests)
    }
  }, [isAdmin])

  const executeAction = async (action, products = []) => {
    if (!action || action.type === 'none') return
    if (action.type === 'update_order_status' && isAdmin) {
      if (action.status === 'cancelled' && !window.confirm(`Cancel order ${action.order.orderNumber}?`)) return
      const data = await apiRequest(`/ai/admin/orders/${encodeURIComponent(action.order._id)}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status: action.status },
      })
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

  const sendMessage = async (event, voiceTranscript) => {
    event?.preventDefault()
    const content = normalizeTranscript(voiceTranscript || message)
    if (!content || turnLockRef.current || conversationBusyRef.current || busy) return
    const cooldownSeconds = Math.ceil((rateLimitedUntilRef.current - Date.now()) / 1000)
    if (cooldownSeconds > 0) {
      const cooldownMessage = `The assistant is busy. Please try again in ${cooldownSeconds} seconds.`
      setError(cooldownMessage)
      setVoiceMessage(`Please wait ${cooldownSeconds}s before trying again.`)
      setLiveAgentStatus(liveVoiceRef.current ? 'listening' : 'idle')
      return
    }
    const now = Date.now()
    if (
      voiceTranscript
      && lastSentTranscriptRef.current.text.toLowerCase() === content.toLowerCase()
      && now - lastSentTranscriptRef.current.time < 3500
    ) return
    if (voiceTranscript) lastSentTranscriptRef.current = { text: content, time: now }
    streamingSpeechBufferRef.current = ''
    setMessage('')
    setError('')
    setVoiceMessage('')
    conversationBusyRef.current = true
    turnLockRef.current = true
    speechStartPendingRef.current = false
    setLiveAgentStatus('thinking')
    const romanUrduMode = isRomanUrduText(content)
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
    try {
      if (isSeller && pendingSellerDraft && isAffirmativeConfirmation(content)) {
        const result = await submitSellerProductDraft(pendingSellerDraft)
        if (result) speak(result.message)
        return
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
          currentProductSlug: readCurrentProductSlug(location.pathname),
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
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          const eventData = JSON.parse(line)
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
        if (liveVoiceRef.current && !speechActiveRef.current) resumeLiveVoice()
      }
    }
  }
  useEffect(() => {
    sendMessageRef.current = sendMessage
  })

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

  const scheduleSpeechTurn = () => {
    window.clearTimeout(speechSilenceTimerRef.current)
    speechSilenceTimerRef.current = window.setTimeout(() => {
      const completeTranscript = mergeSpeechTranscript(
        speechTranscriptRef.current,
        interimTranscriptRef.current,
      )
      speechTranscriptRef.current = ''
      interimTranscriptRef.current = ''
      speechSilenceTimerRef.current = null
      if (!completeTranscript || turnLockRef.current || conversationBusyRef.current) return
      setVoiceMessage('Heard you. Thinking…')
      setLiveAgentStatus('thinking')
      sendMessageRef.current?.(null, completeTranscript)
    }, 450)
  }

  const startListening = (forceLive = false) => {
    if (geminiSpeechCaptureRef.current.stream) return
    if (listening && !forceLive) {
      liveVoiceRef.current = false
      setLiveVoice(false)
      setLiveAgentStatus('idle')
      setMenuOpen(false)
      speechRecognitionRef.current?.stop()
      setListening(false)
      setVoiceMessage('Voice capture stopped.')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceMessage('Browser voice recognition is unavailable. Switching to Gemini voice input…')
      startGeminiSpeechCaptureRef.current?.()
      return
    }
    window.clearTimeout(speechRestartTimerRef.current)
    if (speechRecognitionRef.current) {
      try { speechRecognitionRef.current.stop() } catch { /* Recognition may already be stopped. */ }
    }
    const recognition = new Recognition()
    recognition.lang = speechLanguage === 'auto'
      ? (navigator.language || 'en-PK')
      : speechLanguage === 'roman-urdu'
      ? 'ur-PK'
      : speechLanguage
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    finalizedSpeechResultIndexesRef.current = new Set()
    recognition.onstart = () => {
      setListening(true)
      const currentStatus = speechActiveRef.current
        ? 'speaking'
        : conversationBusyRef.current || turnLockRef.current ? 'thinking' : liveVoiceRef.current ? 'listening' : 'idle'
      setLiveAgentStatus(currentStatus)
      setVoiceMessage(currentStatus === 'speaking'
        ? 'Speaking…'
        : currentStatus === 'thinking' ? 'Thinking…' : liveVoiceRef.current ? 'Listening…' : 'Voice input ready.')
    }
    recognition.onspeechstart = () => {
      if (!liveVoiceRef.current) return
      speechStartPendingRef.current = true
      markUserSpeechActivity(true, 900)
    }
    recognition.onspeechend = () => {
      markUserSpeechActivity(false)
    }
    recognition.onresult = (event) => {
      if (speechRecognitionRef.current !== recognition) return
      const finalParts = []
      const interimParts = []
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result[0].transcript.trim()
        if (result.isFinal) {
          if (!finalizedSpeechResultIndexesRef.current.has(index)) {
            finalizedSpeechResultIndexesRef.current.add(index)
            finalParts.push(transcript)
          }
        } else {
          interimParts.push(transcript)
        }
      }
      const transcript = finalParts.join(' ').trim()
      const interimTranscript = normalizeTranscript(interimParts.join(' '))
      const candidateTranscript = normalizeTranscript([transcript, interimTranscript].filter(Boolean).join(' '))
      if (candidateTranscript) recognitionNetworkFailureCountRef.current = 0
      if (conversationBusyRef.current && !speechActiveRef.current) {
        if (!liveVoiceRef.current || !candidateTranscript) {
          speechStartPendingRef.current = false
          return
        }
        interruptForBargeIn()
      }
      if (turnLockRef.current && !speechActiveRef.current && !speechQueueActiveRef.current) return
      if (speechActiveRef.current || speechQueueActiveRef.current) {
        if (
          !liveVoiceRef.current
          || !candidateTranscript
          || isAssistantSpeechEcho(candidateTranscript, assistantSpeechTextRef.current)
        ) return
        interruptForBargeIn()
        markUserSpeechActivity(true, 700)
      } else if (
        liveVoiceRef.current
        && Date.now() - assistantSpeechEndedAtRef.current < 4000
        && isAssistantSpeechEcho(candidateTranscript, assistantSpeechTextRef.current)
      ) {
        return
      } else if (
        liveVoiceRef.current
        && Date.now() - lastSentTranscriptRef.current.time < 1800
        && isAssistantSpeechEcho(candidateTranscript, assistantSpeechTextRef.current)
      ) {
        return
      }
      if (candidateTranscript && !speechActiveRef.current) markUserSpeechActivity(true, 700)
      if (transcript) {
        const now = Date.now()
        const normalizedTranscript = normalizeTranscript(transcript)
        if (!normalizedTranscript) return
        if (
          lastFinalTranscriptRef.current.text.toLowerCase() === normalizedTranscript.toLowerCase()
          && now - lastFinalTranscriptRef.current.time < 2500
        ) return
        lastFinalTranscriptRef.current = { text: normalizedTranscript, time: now }
        speechTranscriptRef.current = mergeSpeechTranscript(speechTranscriptRef.current, transcript)
      }
      if (interimTranscript) {
        interimTranscriptRef.current = interimTranscript
      } else if (transcript) {
        interimTranscriptRef.current = ''
      }
      const currentTurn = mergeSpeechTranscript(speechTranscriptRef.current, interimTranscriptRef.current)
      if (currentTurn) {
        setMessage(currentTurn)
        setVoiceMessage(interimTranscript
          ? `Listening: ${interimTranscript.slice(0, 100)}`
          : 'Listening…')
        setLiveAgentStatus('listening')
        if (transcript) scheduleSpeechTurn()
      }
      if (!candidateTranscript) speechStartPendingRef.current = false
    }
    recognitionErrorRef.current = false
    recognition.onerror = (event) => {
      if (liveVoiceRef.current && (event.error === 'no-speech' || event.error === 'aborted')) {
        recognitionErrorRef.current = false
        setListening(true)
        setLiveAgentStatus(speechActiveRef.current
          ? 'speaking'
          : conversationBusyRef.current || turnLockRef.current ? 'thinking' : 'listening')
        setVoiceMessage(speechActiveRef.current
          ? 'Speaking…'
          : conversationBusyRef.current || turnLockRef.current ? 'Thinking…' : 'Listening…')
        return
      }
      if (liveVoiceRef.current && event.error === 'network') {
        recognitionNetworkFailureCountRef.current += 1
        if (recognitionNetworkFailureCountRef.current < 3) {
          recognitionErrorRef.current = false
          setListening(true)
          setLiveAgentStatus(speechActiveRef.current
            ? 'speaking'
            : conversationBusyRef.current || turnLockRef.current ? 'thinking' : 'listening')
          setVoiceMessage('Voice recognition connection dropped. Reconnecting…')
          return
        }
        recognitionErrorRef.current = true
        setListening(false)
        setLiveAgentStatus('listening')
        setVoiceMessage('Browser recognition is unavailable. Switching to Gemini voice input…')
        try { recognition.stop() } catch { /* Recognition may already be stopped. */ }
        window.clearTimeout(speechRestartTimerRef.current)
        speechRestartTimerRef.current = window.setTimeout(() => {
          if (liveVoiceRef.current) startGeminiSpeechCaptureRef.current?.()
        }, 150)
        return
      }
      const errorMessages = {
        'not-allowed': 'Allow microphone access for this site in your browser, then try again.',
        'service-not-allowed': 'Voice recognition is blocked by the browser. Check site permissions and try again.',
        'audio-capture': 'No microphone was found. Connect a microphone and try again.',
        'no-speech': 'No speech was detected. Try speaking again.',
        network: 'Voice recognition is temporarily unavailable. Try again or type your message.',
      }
      setVoiceMessage(errorMessages[event.error] || 'Voice input could not be captured. Check microphone permission and try again.')
      recognitionErrorRef.current = event.error !== 'no-speech'
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        recognitionErrorRef.current = true
        setListening(false)
        setLiveAgentStatus('idle')
        if (event.error === 'service-not-allowed') {
          recognitionNetworkFailureCountRef.current = 3
          setVoiceMessage('Browser voice recognition is blocked. Switching to Gemini voice input…')
        }
      } else if (event.error === 'audio-capture') {
        recognitionErrorRef.current = true
        setListening(false)
        setLiveAgentStatus('idle')
      }
    }
    recognition.onend = () => {
      if (speechRecognitionRef.current === recognition) speechRecognitionRef.current = null
      markUserSpeechActivity(false)
      if (liveVoiceRef.current) {
        if (recognitionErrorRef.current) {
          if (recognitionNetworkFailureCountRef.current >= 3) {
            recognitionErrorRef.current = false
            window.clearTimeout(speechRestartTimerRef.current)
            speechRestartTimerRef.current = null
            startGeminiSpeechCaptureRef.current?.()
            return
          }
          setListening(false)
          setLiveAgentStatus('idle')
          return
        }
        setListening(true)
        setLiveAgentStatus(speechActiveRef.current
          ? 'speaking'
          : conversationBusyRef.current ? 'thinking' : turnLockRef.current ? 'thinking' : 'listening')
        window.clearTimeout(speechRestartTimerRef.current)
        const retryDelay = recognitionNetworkFailureCountRef.current
          ? Math.min(150 * (2 ** recognitionNetworkFailureCountRef.current), 1200)
          : 150
        speechRestartTimerRef.current = window.setTimeout(() => {
          if (liveVoiceRef.current) startListeningRef.current?.(true)
        }, retryDelay)
        return
      }
      setListening(false)
      setLiveAgentStatus('idle')
    }
    speechRecognitionRef.current = recognition
    setVoiceMessage('Listening…')
    setListening(true)
    try {
      recognition.start()
    } catch {
      speechRecognitionRef.current = null
      if (liveVoiceRef.current) {
        setListening(true)
        setLiveAgentStatus('listening')
        setVoiceMessage('Listening…')
        window.clearTimeout(speechRestartTimerRef.current)
        speechRestartTimerRef.current = window.setTimeout(() => {
          if (liveVoiceRef.current) startListeningRef.current?.(true)
        }, 150)
      } else {
        setListening(false)
        setLiveAgentStatus('idle')
        setVoiceMessage('Voice recognition could not start. Check microphone permission and try again.')
      }
    }
  }

  useEffect(() => {
    startListeningRef.current = startListening
  })

  const toggleLiveVoice = () => {
    if (liveVoiceRef.current) {
      liveVoiceRef.current = false
      setLiveVoice(false)
      speechActiveRef.current = false
      setIsSpeaking(false)
      clearSpeechQueue()
      markUserSpeechActivity(false)
      stopNativeSpeech()
      stopGeminiSpeechCaptureRef.current?.()
      setLiveAgentStatus('idle')
      window.clearTimeout(speechSilenceTimerRef.current)
      speechSilenceTimerRef.current = null
      speechTranscriptRef.current = ''
      interimTranscriptRef.current = ''
      window.clearTimeout(speechRestartTimerRef.current)
      speechRecognitionRef.current?.stop()
      setVoiceMessage('Live voice paused.')
      return
    }
    speechTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    finalizedSpeechResultIndexesRef.current = new Set()
    recognitionNetworkFailureCountRef.current = 0
    liveVoiceRef.current = true
    setLiveVoice(true)
    setVoiceEnabled(true)
    setLiveAgentStatus('listening')
    setVoiceMessage('Live voice on. Speak naturally; tap again to pause.')
    if (!speechRecognitionRef.current) startListeningRef.current?.(true)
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
    speechStartPendingRef.current = false
    setLiveVoice(false)
    setLiveAgentStatus('idle')
    setOpen(false)
    window.clearTimeout(speechSilenceTimerRef.current)
    window.clearTimeout(speechRestartTimerRef.current)
    speechSilenceTimerRef.current = null
    speechTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    abortControllerRef.current?.abort()
    stopNativeSpeech()
    speechRecognitionRef.current?.stop()
    stopGeminiSpeechCaptureRef.current?.()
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
  }, [open])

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
    speechTranscriptRef.current = ''
    interimTranscriptRef.current = ''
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
        stopNativeSpeech()
        speechActiveRef.current = false
        setIsSpeaking(false)
        setLiveAgentStatus(liveVoiceRef.current ? 'listening' : 'idle')
      }
      return !enabled
    })
  }

  return (
    <div
      className={`alpha-agent${open ? ' is-open' : ''}${isAdmin ? ' is-admin' : ''}`}
      style={{
        '--alpha-agent-viewport-height': viewportSize.height ? `${viewportSize.height}px` : '100dvh',
        '--alpha-agent-viewport-offset-top': `${viewportSize.offsetTop}px`,
      }}
    >
      {open && (
        <section className="alpha-agent-panel" ref={panelRef} aria-label="Alpha_MATX assistant">
          <header className="alpha-agent-header">
            <span className="alpha-agent-avatar"><Bot size={19} /></span>
            <div><strong>Alpha_MATX</strong><small>{audience}</small></div>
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
