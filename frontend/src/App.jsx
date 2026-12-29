import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import Home from './components/Home'
import AppLoader from './components/AppLoader'
import ProtectedRoute from './components/ProtectedRoute'
import SeoMetadata from './components/SeoMetadata'
import StoreLayout from './components/StoreLayout'
import { AuthProvider } from './context/AuthContext'
import useAuth from './context/useAuth'
import { apiRequest } from './lib/api'
import CartProvider from './context/CartContext'
import WishlistProvider from './context/WishlistContext'
import AuthTransition from './components/AuthTransition'
import AlphaMatxAgent from './components/AlphaMatxAgent'
import './components/alpha-matx-agent.css'

const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const Cart = lazy(() => import('./pages/Cart'))
const Checkout = lazy(() => import('./pages/Checkout'))
const CollectionPage = lazy(() => import('./pages/CollectionPage'))
const Contact = lazy(() => import('./pages/Contact'))
const DepartmentPage = lazy(() => import('./pages/DepartmentPage'))
const Favorites = lazy(() => import('./pages/Favorites'))
const GuidesPage = lazy(() => import('./pages/GuidesPage'))
const Login = lazy(() => import('./pages/Login'))
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'))
const OrderEmailAction = lazy(() => import('./pages/OrderEmailAction'))
const Orders = lazy(() => import('./pages/Orders'))
const ProductDetail = lazy(() => import('./pages/ProductDetail'))
const ProfileSettings = lazy(() => import('./pages/ProfileSettings'))
const SellerDashboard = lazy(() => import('./pages/SellerDashboard'))
const Terms = lazy(() => import('./pages/Terms'))

const ScrollToTop = () => {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  return null
}

const scrollRevealSelector = [
  '.hero-featured-card',
  '.promise-strip > div',
  '.department-showcase-heading',
  '.department-showcase-carousel',
  '.shop-heading',
  '.shop-toolbar',
  '.results-caption',
  '.product-card',
  '.story-section > *',
  '.department-section-heading',
  '.department-category-card',
].join(',')

const ScrollRevealObserver = () => {
  useEffect(() => {
    const root = document.getElementById('root')
    if (
      !root
      || !('IntersectionObserver' in window)
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return undefined

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        observer.unobserve(entry.target)
        entry.target.classList.add('is-scroll-visible')
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })

    const observeElement = (element) => {
      if (element.classList.contains('scroll-reveal')) return
      element.classList.add('scroll-reveal')
      element.addEventListener('transitionend', (event) => {
        if (event.propertyName !== 'opacity' || !element.classList.contains('is-scroll-visible')) return
        element.classList.remove('scroll-reveal', 'is-scroll-visible')
      })
      observer.observe(element)
    }

    const observeTree = (node) => {
      if (!(node instanceof Element)) return
      if (node.matches(scrollRevealSelector)) observeElement(node)
      node.querySelectorAll(scrollRevealSelector).forEach(observeElement)
    }

    observeTree(root)
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(observeTree))
    })
    mutations.observe(root, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      observer.disconnect()
    }
  }, [])

  return null
}

const NotFound = () => (
  <StoreLayout>
    <SeoMetadata
      title="Page not found | Dhaaga Studio"
      description="The page you are looking for could not be found at Dhaaga Studio."
      robots="noindex, nofollow"
    />
    <main className="not-found"><p className="eyebrow">404 / Not found</p><h1>This page took a different turn.</h1><Link className="primary-button" to="/">Return to the collection</Link></main>
  </StoreLayout>
)

const NoIndexPage = ({ title, children }) => (
  <>
    <SeoMetadata
      title={`${title} | Dhaaga Studio`}
      description={`Manage your ${title.toLowerCase()} on Dhaaga Studio.`}
      robots="noindex, nofollow"
    />
    {children}
  </>
)

const OAuthCallback = () => {
  const { acceptSession } = useAuth()
  const exchangeStarted = useRef(false)

  useEffect(() => {
    if (exchangeStarted.current) return
    exchangeStarted.current = true

    const code = new URLSearchParams(window.location.hash.slice(1)).get('code')
    window.history.replaceState(null, '', window.location.pathname)
    if (!/^[a-f0-9]{64}$/i.test(code || '')) {
      window.location.replace('/login?oauthError=Social%20sign-in%20could%20not%20be%20completed.')
      return
    }

    apiRequest('/auth/google/exchange', { method: 'POST', body: { code } })
      .then((data) => {
        acceptSession(data)
        window.location.replace(data.user.role === 'admin' ? '/admin' : data.user.accountType === 'seller' ? '/seller' : '/')
      })
      .catch(() => {
        window.location.replace('/login?oauthError=Social%20sign-in%20could%20not%20be%20completed.')
      })
  }, [acceptSession])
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
          <ScrollRevealObserver />
          <AlphaMatxAgent />
          <div className="store-agent-content">
            <Suspense fallback={<AppLoader label="Arranging the details" />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/products/:slug" element={<ProductDetail />} />
                <Route path="/departments/:departmentSlug/:subcategorySlug" element={<DepartmentPage />} />
                <Route path="/departments/:departmentSlug" element={<DepartmentPage />} />
                <Route path="/collections/:slug" element={<CollectionPage />} />
                <Route path="/hot-sale" element={<CollectionPage featuredType="hot-sale" />} />
                <Route path="/most-recommended" element={<CollectionPage featuredType="most-recommended" />} />
                <Route path="/top-selling" element={<CollectionPage featuredType="top-selling" />} />
                <Route path="/trending" element={<CollectionPage featuredType="trending" />} />
                <Route path="/new-arrivals" element={<CollectionPage featuredType="new-arrivals" />} />
                <Route path="/featured" element={<CollectionPage featuredType="featured" />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/guides" element={<GuidesPage />} />
                <Route path="/guides/:slug" element={<GuidesPage />} />
                <Route path="/favorites" element={<NoIndexPage title="Favorites"><Favorites /></NoIndexPage>} />
                <Route path="/cart" element={<NoIndexPage title="Shopping cart"><Cart /></NoIndexPage>} />
                <Route path="/login" element={<NoIndexPage title="Sign in"><Login /></NoIndexPage>} />
                <Route path="/oauth/callback" element={<NoIndexPage title="Sign in"><OAuthCallback /></NoIndexPage>} />
                <Route path="/checkout" element={<NoIndexPage title="Checkout"><ProtectedRoute><Checkout /></ProtectedRoute></NoIndexPage>} />
                <Route path="/orders" element={<NoIndexPage title="Orders"><ProtectedRoute><Orders /></ProtectedRoute></NoIndexPage>} />
                <Route path="/settings/profile" element={<NoIndexPage title="Profile settings"><ProtectedRoute><ProfileSettings /></ProtectedRoute></NoIndexPage>} />
                <Route path="/seller" element={<NoIndexPage title="Seller dashboard"><ProtectedRoute seller><SellerDashboard /></ProtectedRoute></NoIndexPage>} />
                <Route path="/order-confirmation/:orderNumber" element={<NoIndexPage title="Order confirmation"><ProtectedRoute><OrderConfirmation /></ProtectedRoute></NoIndexPage>} />
                <Route path="/order-email-action" element={<NoIndexPage title="Order email action"><OrderEmailAction /></NoIndexPage>} />
                <Route path="/admin" element={<NoIndexPage title="Admin dashboard"><ProtectedRoute admin><AdminDashboard /></ProtectedRoute></NoIndexPage>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </div>
        </BrowserRouter>
      </WishlistProvider>
    </CartProvider>
  </AuthProvider>
)

export default App
