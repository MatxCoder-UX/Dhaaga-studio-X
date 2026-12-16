import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail, ShieldCheck } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import AppLoader from '../components/AppLoader'
import FeedbackMessage from '../components/FeedbackMessage'
import useAuth from '../context/useAuth'
import { API_URL } from '../lib/api'
import AuthTransition from '../components/AuthTransition'

const formatCountdown = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

const Login = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { login, sendRegistrationCode, sendRegistrationCall, verifyRegistration } = useAuth()
  const [isRegistering, setIsRegistering] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phoneNumber: '',
    accountType: 'customer',
  })
  const [verificationCode, setVerificationCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [callCooldown, setCallCooldown] = useState(0)
  const [activeCodeChannel, setActiveCodeChannel] = useState('email')
  const [error, setError] = useState(() => searchParams.get('oauthError') || '')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [isCalling, setIsCalling] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [socialConfig, setSocialConfig] = useState({ google: true })
  const [signInActive, setSignInActive] = useState(false)
  const redirect = searchParams.get('redirect')
  const formattedOtpTime = formatCountdown(resendCooldown)
  const formattedCallCooldown = formatCountdown(callCooldown)
  const [emailNoticeVisible, setEmailNoticeVisible] = useState(false)

  const startOtpCountdown = (data) => {
    const expiresAt = Date.parse(data.expiresAt || '')
    const seconds = Number.isFinite(expiresAt)
      ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
      : data.retryAfterSeconds || 180
    setResendCooldown(seconds)
  }

  useEffect(() => {
    if (resendCooldown <= 0) return undefined
    const timerId = window.setTimeout(() => {
      setResendCooldown((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearTimeout(timerId)
  }, [resendCooldown])

  useEffect(() => {
    let active = true
    fetch(`${API_URL}/auth/social/config`)
      .then((response) => response.json())
      .then((config) => {
        if (active) setSocialConfig({ google: config.google !== false })
      })
      .catch(() => {
        if (active) setSocialConfig({ google: true })
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (callCooldown <= 0) return undefined
    const timerId = window.setTimeout(() => {
      setCallCooldown((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearTimeout(timerId)
  }, [callCooldown])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      if (isRegistering && !otpSent) {
        const data = await sendRegistrationCode(form)
        setOtpSent(true)
        setVerificationCode('')
        setActiveCodeChannel('email')
        setEmailNoticeVisible(true)
        startOtpCountdown(data)
        setNotice('')
      } else if (isRegistering) {
        const data = await verifyRegistration({ email: form.email, code: verificationCode })
        setIsRegistering(false)
        setForm((current) => ({ ...current, password: '' }))
        setOtpSent(false)
        setEmailNoticeVisible(false)
        setVerificationCode('')
        setResendCooldown(0)
        setCallCooldown(0)
        setActiveCodeChannel('email')
        setNotice(`${data.message} You can now sign in.`)
        return
      } else {
        const signedInUser = await login({ email: form.email, password: form.password })
        setSignInActive(true)
        setIsSubmitting(false)
        const defaultDestination = signedInUser.role === 'admin'
          ? '/admin'
          : signedInUser.accountType === 'seller'
            ? '/seller'
            : '/'
        const destination = redirect && redirect.startsWith('/') && !redirect.startsWith('//')
          ? redirect
          : defaultDestination
        window.setTimeout(() => {
          navigate(destination, { replace: true })
        }, 3000)
        return
      }
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.retryAfterSeconds && isRegistering && !otpSent) {
        setResendCooldown(requestError.retryAfterSeconds)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const resendEmailCode = async () => {
    setError('')
    setNotice('')
    setIsResending(true)
    setIsSubmitting(true)
    try {
      const data = await sendRegistrationCode(form)
      setVerificationCode('')
      setActiveCodeChannel('email')
      setEmailNoticeVisible(true)
      startOtpCountdown(data)
      setNotice('')
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.retryAfterSeconds) setResendCooldown(requestError.retryAfterSeconds)
    } finally {
      setIsSubmitting(false)
      setIsResending(false)
    }
  }

  const requestVoiceCode = async () => {
    setError('')
    setNotice('')
    setIsCalling(true)
    setIsSubmitting(true)
    try {
      const data = await sendRegistrationCall({ email: form.email })
      setVerificationCode('')
      setActiveCodeChannel('voice')
      setEmailNoticeVisible(false)
      startOtpCountdown(data)
      setCallCooldown(data.callRetryAfterSeconds || 0)
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.callRetryAfterSeconds) {
        setCallCooldown(requestError.callRetryAfterSeconds)
      } else if (requestError.retryAfterSeconds) {
        setCallCooldown(requestError.retryAfterSeconds)
      }
    } finally {
      setIsSubmitting(false)
      setIsCalling(false)
    }
  }

  const changeRegistrationDetails = () => {
    setOtpSent(false)
    setEmailNoticeVisible(false)
    setVerificationCode('')
    setResendCooldown(0)
    setCallCooldown(0)
    setActiveCodeChannel('email')
    setError('')
    setNotice('')
  }

  return (
    <StoreLayout>
      <AuthTransition mode="signin" active={signInActive} />
      {isSubmitting && <AppLoader label={isCalling ? 'Placing your verification call' : isResending ? 'Resending your verification code' : isRegistering ? (otpSent ? 'Verifying your code' : 'Sending your verification code') : 'Signing you in securely'} />}
      <main className="auth-page">
        <section className={`auth-card ${isRegistering ? 'is-registering' : 'is-signing-in'}`}>
          <Link className="back-link" to="/"><ArrowLeft size={15} /> Back to the shop</Link>
          <p className="eyebrow">{isRegistering ? 'Join Dhaaga Studio' : 'Welcome back'}</p>
          <h1>{isRegistering ? 'Make your style yours.' : 'Good to see you again.'}</h1>
          <p className="auth-intro">{isRegistering ? 'Create an account to place your order and keep track of every delivery.' : 'Sign in to continue to your order.'}</p>
          {isRegistering && otpSent && activeCodeChannel === 'email' && emailNoticeVisible && (
            <FeedbackMessage message={form.email} onDismiss={() => setEmailNoticeVisible(false)} variant="info" className="registration-email-notice">
              <span className="registration-email-notice-icon" aria-hidden="true"><Mail size={19} /></span>
              <div>
                <strong>Check your email</strong>
                <p>We sent a code to {form.email}. Check your Inbox. If you can’t find it, check Spam/Junk and mark it “Not spam”. Your code expires in 3 minutes.</p>
              </div>
            </FeedbackMessage>
          )}
          {error && <FeedbackMessage message={error} onDismiss={() => setError('')} />}
          {notice && <FeedbackMessage message={notice} onDismiss={() => setNotice('')} variant="success" />}
          <div className="social-signin" aria-label="Social sign-in options">
            <button type="button" disabled={!socialConfig.google} title={socialConfig.google ? 'Sign in with Google' : 'Google OAuth is not configured yet'} onClick={() => {
              const accountType = isRegistering ? form.accountType : 'customer'
              window.location.href = `${API_URL}/auth/google/start?accountType=${accountType}`
            }}>
              <span className="social-provider-mark google-mark" aria-hidden="true">G</span>
              <span>Continue with Google<small>{isRegistering && form.accountType === 'seller' ? 'Register as a seller' : socialConfig.google ? 'Secure sign-in' : 'Setup required'}</small></span>
            </button>
          </div>
          <div className="auth-divider"><span>or continue with email</span></div>
          <form className="form-stack" onSubmit={submit}>
            {isRegistering && <label>Your name<input autoComplete="name" required maxLength={100} disabled={otpSent} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>}
            {isRegistering && !otpSent && (
              <fieldset className="auth-account-type-options">
                <legend>Choose your account</legend>
                <label className="auth-account-type-option">
                  <input
                    type="radio"
                    name="accountType"
                    value="customer"
                    checked={form.accountType === 'customer'}
                    onChange={() => setForm({ ...form, accountType: 'customer' })}
                  />
                  <span><strong>Customer</strong><small>Shop products and manage your orders.</small></span>
                </label>
                <label className="auth-account-type-option">
                  <input
                    type="radio"
                    name="accountType"
                    value="seller"
                    checked={form.accountType === 'seller'}
                    onChange={() => setForm({ ...form, accountType: 'seller' })}
                  />
                  <span><strong>Seller / Supplier</strong><small>List products, manage orders, and track stock purchases.</small></span>
                </label>
              </fieldset>
            )}
            <label>Email address<input type="email" autoComplete="email" required disabled={otpSent} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            {isRegistering && <label>Phone number (optional)<input type="tel" autoComplete="tel" inputMode="tel" placeholder="+923001234567" disabled={otpSent} value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} /><small>Add it with country code if you want the voice-call option.</small></label>}
            {isRegistering && (
              <label>
                Password
                <div className="password-input-wrap">
                  <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} disabled={otpSent} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
                  <button className="password-visibility" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </div>
                <small>At least 8 characters, including an uppercase letter and special character.</small>
              </label>
            )}
            {!isRegistering && (
              <label>
                Password
                <div className="password-input-wrap">
                  <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
                  <button className="password-visibility" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </div>
              </label>
            )}
            {isRegistering && otpSent && (
              <>
                <label>{activeCodeChannel === 'voice' ? 'Phone call verification code' : 'Email verification code'}<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" /></label>
                <div className="otp-actions">
                  <span>{resendCooldown > 0 ? `Code expires in ${formattedOtpTime}` : 'Code expired. Choose how to get a new one.'}</span>
                  {resendCooldown === 0 && (
                    <>
                      <button type="button" disabled={isSubmitting} onClick={resendEmailCode}>Resend email code</button>
                      <button type="button" disabled={isSubmitting || !form.phoneNumber || callCooldown > 0} onClick={requestVoiceCode}>
                        {callCooldown > 0 ? `Call in ${formattedCallCooldown}` : 'Get code by voice call'}
                      </button>
                    </>
                  )}
                  <button type="button" disabled={isSubmitting} onClick={changeRegistrationDetails}>Change details</button>
                </div>
                {!form.phoneNumber && resendCooldown === 0 && <small>Add a phone number using “Change details” to enable calls.</small>}
              </>
            )}
            <button className="primary-button form-submit" type="submit">{isRegistering ? (otpSent ? 'Verify code & create account' : 'Send verification code') : 'Sign in'} <ArrowRight size={17} /></button>
          </form>
          <p className="auth-switch">
            {isRegistering ? 'Already have an account?' : 'New to Dhaaga Studio?'}
            {' '}<button type="button" onClick={() => { setIsRegistering((value) => !value); setOtpSent(false); setEmailNoticeVisible(false); setVerificationCode(''); setResendCooldown(0); setCallCooldown(0); setActiveCodeChannel('email'); setError(''); setNotice('') }}>{isRegistering ? 'Sign in' : 'Create an account'}</button>
          </p>
          <p className="secure-caption"><ShieldCheck size={15} /> Your account details are protected.</p>
        </section>
      </main>
    </StoreLayout>
  )
}

export default Login
