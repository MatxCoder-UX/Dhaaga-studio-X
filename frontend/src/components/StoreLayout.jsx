import SiteFooter from './SiteFooter'
import SiteHeader from './SiteHeader'

const StoreLayout = ({ children }) => (
  <div className="store-shell">
    <SiteHeader />
    {children}
    <SiteFooter />
  </div>
)

export default StoreLayout
