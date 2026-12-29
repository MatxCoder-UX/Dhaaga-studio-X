import { ArrowLeft, CreditCard, PackageCheck, ShieldCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import StoreLayout from '../components/StoreLayout'
import SeoMetadata from '../components/SeoMetadata'

const termsRibbons = [
  {
    id: 'products-orders',
    letter: 'A',
    icon: PackageCheck,
    eyebrow: '01 / Shopping',
    title: 'Products & orders',
    text: 'Product details, images and availability are shown as carefully as possible, but colours can look different across screens and stock may change. Placing an order is a request to buy; it is accepted when the website displays or sends your order confirmation.',
  },
  {
    id: 'pricing-payments',
    letter: 'B',
    icon: CreditCard,
    eyebrow: '02 / Checkout',
    title: 'Pricing & payment',
    text: 'Prices are shown in Pakistani rupees. The checkout page displays the payable total and available payment methods before you place an order. Current delivery pricing is free on orders with a subtotal of Rs 15,000 or more and Rs 250 below that threshold; the final charge shown at checkout applies.',
  },
  {
    id: 'delivery-returns',
    letter: 'C',
    icon: Truck,
    eyebrow: '03 / Fulfilment',
    title: 'Delivery & order concerns',
    text: 'Delivery estimates depend on your location, carrier and circumstances outside the store’s control. If an order arrives damaged, incorrect or incomplete, contact our team with your order number before arranging a return. We will review the matter under the return terms presented for that order and applicable consumer rights.',
  },
  {
    id: 'cookies',
    letter: 'D',
    icon: ShieldCheck,
    eyebrow: '04 / Your account',
    title: 'Accounts, privacy & cookies',
    text: 'Keep your sign-in details private and make sure your order information is accurate. Essential browser storage supports sign-in and your cart. Optional analytics and advertising cookies are not currently enabled. We record your cookie choice, policy version and decision time using a hashed browser identifier; the admin view shows aggregate counts and recent decisions without that identifier.',
  },
]

const Terms = () => (
  <StoreLayout>
    <SeoMetadata
      title="Shopping Terms & Conditions | Dhaaga Studio"
      description="Read Dhaaga Studio's terms for products, orders, pricing, delivery, accounts and website use."
      keywords="Dhaaga Studio terms, shopping terms Pakistan, delivery terms, order terms, online store policy"
    />
    <main className="terms-page">
      <header className="terms-hero">
        <div>
          <p className="eyebrow">Dhaaga Studio · The details</p>
          <h1>Terms & <em>conditions.</em></h1>
          <p>Clear, straightforward information about shopping with us and using this website.</p>
        </div>
        <div className="terms-hero-meta">
          <Link className="terms-shop-button" to="/#shop"><ArrowLeft size={14} /> Back to shop</Link>
          <span className="terms-updated">Last updated · 8 December 2026</span>
        </div>
      </header>

      <section className="terms-ribbons" aria-label="Our shopping terms">
        {termsRibbons.map(({ id, letter, icon: Icon, eyebrow, title, text }, index) => (
          <article className={`terms-ribbon terms-ribbon-${index + 1}`} id={id} key={id}>
            <span className="terms-ribbon-letter" aria-hidden="true">{letter}</span>
            <div className="terms-ribbon-copy">
              <span className="terms-ribbon-eyebrow">{eyebrow}</span>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
            <span className="terms-ribbon-icon" aria-hidden="true"><Icon size={22} /></span>
          </article>
        ))}
      </section>

      <section className="terms-detail-grid" aria-label="Additional terms">
        <article className="terms-detail-card">
          <span>05 / Website use</span>
          <h2>Use the site responsibly.</h2>
          <p>
            Use the website lawfully and do not interfere with its security, availability or other customers’
            access. Site text, branding, photography and design belong to their respective owners; do not copy
            or reuse them without permission.
          </p>
        </article>
        <article className="terms-detail-card terms-detail-card-warm">
          <span>06 / Questions & updates</span>
          <h2>We’re here to help.</h2>
          <p>
            We may update these terms as our services change. The latest version and its update date will appear
            here. Nothing on this page removes any consumer rights that cannot be limited by law.
          </p>
          <Link to="/contact">Contact our team <span aria-hidden="true">↗</span></Link>
        </article>
      </section>

      <p className="terms-legal-note">
        These terms are general store information, not legal advice. Contact us if anything is unclear before
        placing an order.
      </p>
    </main>
  </StoreLayout>
)

export default Terms
