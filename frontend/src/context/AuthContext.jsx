import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../lib/api'
import AuthContext from './auth-context'

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ecommerce-user') || 'null')
    } catch {
      return null
    }
  })
  const [isAuthLoading, setIsAuthLoading] = useState(() => Boolean(localStorage.getItem('ecommerce-token')))

  useEffect(() => {
    if (!localStorage.getItem('ecommerce-token')) return undefined

    let active = true
    apiRequest('/auth/me', { auth: true })
      .then(({ user: currentUser }) => {
        localStorage.setItem('ecommerce-user', JSON.stringify(currentUser))
        if (active) setUser(currentUser)
      })
      .catch((error) => {
        if (error.status === 401 || error.status === 403) {
          localStorage.removeItem('ecommerce-token')
          localStorage.removeItem('ecommerce-user')
          if (active) setUser(null)
        } else {
          console.error('Unable to refresh the signed-in user:', error)
        }
      })
      .finally(() => {
        if (active) setIsAuthLoading(false)
      })

    return () => { active = false }
  }, [])

  const saveSession = useCallback((data) => {
    localStorage.setItem('ecommerce-token', data.token)
    localStorage.setItem('ecommerce-user', JSON.stringify(data.user))
    setUser(data.user)
    setIsAuthLoading(false)
  }, [])

  const updateUser = (nextUser) => {
    localStorage.setItem('ecommerce-user', JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const refreshUser = async () => {
    const data = await apiRequest('/auth/me', { auth: true })
    updateUser(data.user)
    return data.user
  }

  const login = useCallback(async (credentials) => {
    const data = await apiRequest('/auth/login', { method: 'POST', body: credentials })
    saveSession(data)
    return data.user
  }, [saveSession])

  const sendRegistrationCode = (details) => apiRequest('/auth/register', {
    method: 'POST',
    body: details,
  })

  const sendRegistrationCall = (details) => apiRequest('/auth/register/call', {
    method: 'POST',
    body: details,
  })

  const verifyRegistration = (verification) => apiRequest('/auth/register/verify', {
    method: 'POST',
    body: verification,
  })

  const logout = () => {
    localStorage.removeItem('ecommerce-token')
    localStorage.removeItem('ecommerce-user')
    setUser(null)
    setIsAuthLoading(false)
  }

  const value = useMemo(() => ({
    user,
    login,
    sendRegistrationCode,
    sendRegistrationCall,
    verifyRegistration,
    updateUser,
    refreshUser,
    acceptSession: saveSession,
    logout,
    isAuthLoading,
  }), [isAuthLoading, login, saveSession, user])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
