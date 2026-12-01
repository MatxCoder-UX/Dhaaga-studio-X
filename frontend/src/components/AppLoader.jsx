import { LoaderCircle } from 'lucide-react'
import BrandLogo from './BrandLogo'

const AppLoader = ({ label = 'Preparing your experience' }) => (
  <div className="app-loader" role="status" aria-live="polite">
    <div className="loader-mark"><BrandLogo compact className="loader-brand-mark" /><LoaderCircle className="loader-ring" size={76} /></div>
    <BrandLogo className="loader-brand" />
    <p className="loader-label">{label}<span className="loader-ellipsis">...</span></p>
  </div>
)

export default AppLoader
