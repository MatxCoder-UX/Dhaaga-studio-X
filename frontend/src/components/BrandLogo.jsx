const BrandLogo = ({ className = '', compact = false }) => (
  <span className={`brand-logo${compact ? ' brand-logo-compact' : ''}${className ? ` ${className}` : ''}`}>
    <svg className="brand-logo-mark" viewBox="0 0 48 48" aria-hidden="true">
      <circle className="brand-logo-orbit" cx="24" cy="24" r="20.5" />
      <path className="brand-logo-thread" d="M25 6.5C21.7 13 13.2 19.1 13.2 27.1c0 7.5 5.2 13.1 11.6 13.1 5.8 0 10.1-4.1 10.1-9.2 0-4.3-3-7.5-7.1-7.5-3.5 0-6 2.4-6 5.4 0 2.1 1.4 3.8 3.4 4.2" />
      <path className="brand-logo-thread-accent" d="M22.2 39.1c2.8-5.3 10.5-10.1 13.1-16.4 1.6-3.9.4-8.2-2.8-11.2" />
      <path className="brand-logo-needle" d="m18.7 31.6 12.5-20.2" />
      <circle className="brand-logo-needle-tip" cx="31.7" cy="10.7" r="1.7" />
    </svg>
    {!compact && (
      <span className="brand-logo-type">
        <span>DHAAGA</span>
        <small>STUDIO</small>
      </span>
    )}
  </span>
)

export default BrandLogo
