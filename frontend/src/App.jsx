import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import Home from './components/Home'
import AppLoader from './components/AppLoader'
import ProtectedRoute from './components/ProtectedRoute'
import StoreLayout from './components/StoreLayout'
import { AuthProvider } from './context/AuthContext'
import CartProvider from './context/CartContext'
import WishlistProvider from './context/WishlistContext'
import AuthTransition from './components/AuthTransition'

const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const Cart = lazy(() => import('./pages/Cart'))
const Checkout = lazy(() => import('./pages/Checkout'))
const CollectionPage = lazy(() => import('./pages/CollectionPage'))
const Contact = lazy(() => import('./pages/Contact'))
const DepartmentPage = lazy(() => import('./pages/DepartmentPage'))
const Favorites = lazy(() => import('./pages/Favorites'))
const Login = lazy(() => import('./pages/Login'))
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'))
const OrderEmailAction = lazy(() => import('./pages/OrderEmailAction'))
const Orders = lazy(() => import('./pages/Orders'))
const ProductDetail = lazy(() => import('./pages/ProductDetail'))
const ProfileSettings = lazy(() => import('./pages/ProfileSettings'))

const RouteLoader = () => {
  const location = useLocation()
  const [readyKey, setReadyKey] = useState(null)

  useEffect(() => {
    const timerId = window.setTimeout(() => setReadyKey(location.key), 480)
    return () => window.clearTimeout(timerId)
  }, [location.key])

  return readyKey === location.key ? null : <AppLoader label="Arranging the details" />
}

const ScrollToTop = () => {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  return null
}

const NotFound = () => (
  <StoreLayout>
    <main className="not-found"><p className="eyebrow">404 / Not found</p><h1>This page took a different turn.</h1><Link className="primary-button" to="/">Return to the collection</Link></main>
  </StoreLayout>
)

const OAuthCallback = () => {
  const [searchParams] = useSearchParams()
  useEffect(() => {
    const token = searchParams.get('token')
    const userJson = searchParams.get('user')
    if (!token || !userJson) {
      window.location.replace('/login?oauthError=Social%20sign-in%20could%20not%20be%20completed.')
      return
    }
    try {
      const user = JSON.parse(userJson)
      localStorage.setItem('ecommerce-token', token)
      localStorage.setItem('ecommerce-user', JSON.stringify(user))
      window.setTimeout(() => {
        window.location.replace(user.role === 'admin' ? '/admin' : '/')
      }, 3000)
    } catch {
      window.location.replace('/login?oauthError=Social%20sign-in%20could%20not%20be%20completed.')
    }
  }, [searchParams])
  return (
    <AuthTransition mode="signin" active />
  )
}

const App = () => (
  <AuthProvider>
    <CartProvider>
      <WishlistProvider>
        <BrowserRouter>
          <ScrollToTop />
          <RouteLoader />
          <Suspense fallback={<AppLoader label="Arranging the details" />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/products/:slug" element={<ProductDetail />} />
              <Route path="/departments/:departmentSlug/:subcategorySlug" element={<DepartmentPage />} />
              <Route path="/departments/:departmentSlug" element={<DepartmentPage />} />
              <Route path="/collections/:slug" element={<CollectionPage />} />
              <Route path="/hot-sale" element={<CollectionPage featuredType="hot-sale" />} />
              <Route path="/most-recommended" element={<CollectionPage featuredType="most-recommended" />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/login" element={<Login />} />
              <Route path="/oauth/callback" element={<OAuthCallback />} />
              <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
              <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
              <Route path="/settings/profile" element={<ProtectedRoute><ProfileSettings /></ProtectedRoute>} />
              <Route path="/order-confirmation/:orderNumber" element={<ProtectedRoute><OrderConfirmation /></ProtectedRoute>} />
              <Route path="/order-email-action" element={<OrderEmailAction />} />
              <Route path="/admin" element={<ProtectedRoute admin><AdminDashboard /></ProtectedRoute>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </WishlistProvider>
    </CartProvider>
  </AuthProvider>
)

export default App
