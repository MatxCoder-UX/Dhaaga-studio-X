import { Navigate, useLocation } from 'react-router-dom'
import AppLoader from './AppLoader'
import useAuth from '../context/useAuth'

const ProtectedRoute = ({ children, admin = false, seller = false }) => {
  const { user, isAuthLoading } = useAuth()
  const location = useLocation()

  if (isAuthLoading) return <AppLoader label="Checking your account" />
  if (!user) {
    const redirect = `${location.pathname}${location.search}`
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />
  }
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />
  if (seller && (user.role !== 'user' || user.accountType !== 'seller')) return <Navigate to="/" replace />
  return children
}

export default ProtectedRoute
