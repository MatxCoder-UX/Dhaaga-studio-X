import { useEffect, useRef } from 'react'
import { AlertCircle, CheckCircle2, Info } from 'lucide-react'

const icons = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
}

const FeedbackMessage = ({ message, onDismiss, variant = 'error', className = '', children }) => {
  const messageRef = useRef(null)
  const onDismissRef = useRef(onDismiss)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    if (!message) {
      return undefined
    }

    const frameId = window.requestAnimationFrame(() => {
      const element = messageRef.current
      if (!element?.scrollIntoView) return
      element.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      })
    })
    const timeoutId = window.setTimeout(() => {
      onDismissRef.current?.()
    }, 3000)

    return () => {
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(timeoutId)
    }
  }, [message])

  if (!message) return null

  const Icon = icons[variant] || Info

  return (
    <div
      ref={messageRef}
      className={`site-feedback-toast site-feedback-${variant} ${className}`.trim()}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      {children || (
        <>
          <span className="site-feedback-icon" aria-hidden="true"><Icon size={18} /></span>
          <span className="site-feedback-copy">{message}</span>
        </>
      )}
    </div>
  )
}

export default FeedbackMessage
