import { Check, LogOut } from 'lucide-react'

const AuthTransition = ({ mode = 'signout', active = false }) => {
  if (!active) return null

  return (
    <div className={`auth-transition auth-transition-${mode}`} role="status" aria-live="polite">
      <div className="auth-transition-orb">
        {mode === 'signout' ? <LogOut size={25} /> : <Check size={25} />}
      </div>
      <div>
        <strong>{mode === 'signout' ? 'Signing you out' : 'Welcome back'}</strong>
        <span>{mode === 'signout' ? 'Your session is closing safely' : 'Your account is ready'}</span>
      </div>
      <span className="auth-transition-progress" />
    </div>
  )
}

export default AuthTransition
