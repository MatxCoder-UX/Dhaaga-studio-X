import SiteFooter from './SiteFooter'
import SiteHeader from './SiteHeader'
import CookieConsent from './CookieConsent'

const StoreLayout = ({ children }) => (
  <div className="store-shell">
    <SiteHeader />
    {children}
    <SiteFooter />
    <CookieConsent />
  </div>
)

export default StoreLayout
