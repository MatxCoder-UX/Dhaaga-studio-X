import { useEffect, useState } from 'react'
import { ArrowLeft, Save, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import FeedbackMessage from '../components/FeedbackMessage'
import ImageCropUploader from '../components/ImageCropUploader'
import StoreLayout from '../components/StoreLayout'
import useAuth from '../context/useAuth'
import { apiRequest } from '../lib/api'

const ProfileSettings = () => {
  const { user, updateUser } = useAuth()
  const [form, setForm] = useState({ name: user.name || '', username: user.username || '' })
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '')
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('alpha-matx-profile-ready'))
  }, [])

  useEffect(() => {
    const handleAgentProfileUpdate = (event) => {
      const source = event.detail?.fields
      const fields = source && typeof source === 'object'
        ? Object.fromEntries(['name', 'username'].flatMap((key) => (
          typeof source[key] === 'string' && source[key].trim() ? [[key, source[key].trim().slice(0, key === 'name' ? 100 : 24)]] : []
        )))
        : {}
      if (!Object.keys(fields).length) {
        event.detail?.respond?.({ applied: false, reason: 'No supported profile fields were provided.' })
        return
      }
      const resultingState = { ...form, ...fields }
      setForm(resultingState)
      void (async () => {
        try {
          const { user: savedUser, message: savedMessage } = await apiRequest('/auth/profile', {
            method: 'PATCH',
            auth: true,
            body: resultingState,
          })
          updateUser(savedUser)
          setAvatarUrl(savedUser.avatarUrl || avatarUrl)
          setMessage(savedMessage)
          event.detail?.respond?.({ applied: true, fields: Object.keys(fields), resultingState })
        } catch (requestError) {
          setError(requestError.message)
          event.detail?.respond?.({ applied: false, reason: requestError.message, resultingState })
        }
      })()
    }
    window.addEventListener('alpha-matx-update-profile', handleAgentProfileUpdate)
    return () => window.removeEventListener('alpha-matx-update-profile', handleAgentProfileUpdate)
  }, [avatarUrl, form, updateUser])

  const saveProfile = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    setMessage('')
    try {
      const { user: savedUser, message: savedMessage } = await apiRequest('/auth/profile', {
        method: 'PATCH',
        auth: true,
        body: form,
      })
      updateUser(savedUser)
      setAvatarUrl(savedUser.avatarUrl || avatarUrl)
      setMessage(savedMessage)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  const updateAvatar = (nextAvatarUrl) => {
    setAvatarUrl(nextAvatarUrl)
    updateUser({ ...user, avatarUrl: nextAvatarUrl })
  }

  return (
    <StoreLayout>
      <main className="profile-settings-page" data-alpha-matx-profile-ready="true">
        <Link className="back-link" to="/"><ArrowLeft size={15} /> Back to store</Link>
        <header className="profile-settings-heading"><p className="eyebrow">Your account</p><h1>Profile settings</h1><p>Keep your details current and make your account feel like yours.</p></header>
        <form className="profile-settings-card" onSubmit={saveProfile}>
          <div className="profile-settings-intro"><span className="profile-settings-icon"><UserRound size={20} /></span><div><h2>Personal details</h2><p>Your name and username appear on your account.</p></div></div>
          <ImageCropUploader
            value={avatarUrl}
            onChange={updateAvatar}
            uploadPath="/auth/profile/avatar"
            aspect={1}
            label="Profile photo"
          />
          <label className="profile-field">Full name<input required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="profile-field">Username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9._]{3,24}" autoComplete="username" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value.toLowerCase() })} placeholder="e.g. dhaaga_fan" /><small>3–24 letters, numbers, dots, or underscores.</small></label>
          <div className="profile-readonly"><span>Email</span><strong>{user.email}</strong><small><ShieldCheck size={14} /> Email address is managed securely.</small></div>
          {error && <FeedbackMessage message={error} onDismiss={() => setError('')} />}
          {message && <FeedbackMessage message={message} onDismiss={() => setMessage('')} variant="success" />}
          <button className="primary-button profile-save-button" type="submit" disabled={isSaving}><Save size={16} /> {isSaving ? 'Saving…' : 'Save profile'}</button>
        </form>
      </main>
    </StoreLayout>
  )
}

export default ProfileSettings
