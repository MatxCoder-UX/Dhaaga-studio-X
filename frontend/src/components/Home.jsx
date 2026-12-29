import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Leaf, PackageCheck, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../context/useAuth'
import guides from '../data/guides'
import { getProductCategories } from '../lib/api'
import SeoMetadata from './SeoMetadata'
import CustomerCareSection from './CustomerCareSection'
import ProductGrid from './ProductGrid'
import StoreLayout from './StoreLayout'
import { createStoreStructuredData } from '../lib/seo'

const homeStructuredData = createStoreStructuredData()

const heroSlides = [
  {
    image: 'photo-1529139574466-a303027c1d8b',
    eyebrow: 'The Dhaaga edit · Made in Pakistan',
    heading: <>The art of<br /><em>effortless</em> fashion.</>,
    description: 'Easy-to-wear fashion and everyday finds, thoughtfully selected to make getting dressed feel effortless.',
    caption: 'A little more you, every day.',
    link: '#shop',
    linkLabel: 'Explore the collection',
  },
  {
    image: 'photo-1596755094514-f87e34085b2c',
    eyebrow: 'Easy, refined layers',
    heading: <>Everyday looks,<br /><em>made</em> easy.</>,
    description: 'Discover easy-to-style pieces made for the little moments and the big plans in between.',
    caption: 'Considered layers, effortless style.',
    link: '#shop',
    linkLabel: 'Find your fit',
  },
  {
    image: 'photo-1556821840-3a63f95609a7',
    eyebrow: 'Soft everyday comfort',
    heading: <>Comfort that<br /><em>moves</em> with you.</>,
    description: 'Relaxed essentials, wearable colours and feel-good fabrics for wherever today takes you.',
    caption: 'Make room for comfort.',
    link: '#shop',
    linkLabel: 'Shop everyday essentials',
  },
  {
    image: 'photo-1523398002811-999ca8dec234',
    eyebrow: 'Limited-time offers',
    heading: <>Good finds.<br /><em>Better</em> prices.</>,
    description: 'Shop selected styles at special prices while these limited-time offers are here.',
    caption: 'A little more style for less.',
    link: '/hot-sale',
    linkLabel: 'Explore Hot Sale',
  },
]

const unsplashImageUrl = (image, width, height, quality = 65) => (
  `https://images.unsplash.com/${image}?auto=format&fit=crop&w=${width}${height ? `&h=${height}` : ''}&q=${quality}`
)

const Home = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [activeSlide, setActiveSlide] = useState(0)
  const [departments, setDepartments] = useState([])
  const [departmentError, setDepartmentError] = useState('')
  const [activeDepartment, setActiveDepartment] = useState(0)
  const [departmentRotationPaused, setDepartmentRotationPaused] = useState(false)
  const departmentTouchStart = useRef(null)
  const departmentStageRef = useRef(null)
  const departmentWheelLocked = useRef(false)
  const departmentWheelReset = useRef(null)
  const activeHero = heroSlides[activeSlide]

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timerId = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % heroSlides.length)
    }, 5000)
    return () => window.clearInterval(timerId)
  }, [])

  useEffect(() => {
    if (departments.length < 2 || departmentRotationPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }
    const timerId = window.setInterval(() => {
      setActiveDepartment((current) => (current + 1) % departments.length)
    }, 4200)
    return () => window.clearInterval(timerId)
  }, [departmentRotationPaused, departments.length])

  useEffect(() => {
    const stage = departmentStageRef.current
    const departmentCount = departments.length
    if (!stage || departmentCount < 2) return undefined

    const handleWheel = (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      const scrollDistance = event.deltaX
      if (Math.abs(scrollDistance) < 12) return

      event.preventDefault()
      if (departmentWheelLocked.current) return

      departmentWheelLocked.current = true
      const direction = scrollDistance > 0 ? 1 : -1
      setActiveDepartment((current) => (current + direction + departmentCount) % departmentCount)
      departmentWheelReset.current = window.setTimeout(() => {
        departmentWheelLocked.current = false
      }, 680)
    }

    stage.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      stage.removeEventListener('wheel', handleWheel)
      if (departmentWheelReset.current) {
        window.clearTimeout(departmentWheelReset.current)
        departmentWheelReset.current = null
      }
      departmentWheelLocked.current = false
    }
  }, [departments.length])

  useEffect(() => {
    let active = true
    getProductCategories()
      .then((items) => {
        if (active) setDepartments(items)
      })
      .catch((requestError) => {
        if (active) setDepartmentError(requestError.message)
      })
    return () => { active = false }
  }, [])

  const showSlide = (slideIndex) => {
    setActiveSlide((slideIndex + heroSlides.length) % heroSlides.length)
  }

  const handleBuyNow = useCallback((product) => {
    const checkoutPath = `/checkout?product=${encodeURIComponent(product.slug)}`
    navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
  }, [navigate, user])

  const moveDepartment = (direction) => {
    setActiveDepartment((current) => (
      (current + direction + departments.length) % departments.length
    ))
  }

  const finishDepartmentSwipe = (event) => {
    if (departmentTouchStart.current !== null && event.changedTouches.length > 0) {
      const swipeDistance = event.changedTouches[0].clientX - departmentTouchStart.current
      if (Math.abs(swipeDistance) > 45) moveDepartment(swipeDistance < 0 ? 1 : -1)
    }
    departmentTouchStart.current = null
    setDepartmentRotationPaused(false)
  }

  return (
    <StoreLayout>
      <SeoMetadata
        title="Dhaaga Studio Pakistan | Everyday Fashion & Essentials"
        description="Shop everyday fashion, clothing, shoes, accessories and home essentials online in Pakistan with cash on delivery at Dhaaga Studio."
        keywords="Dhaaga Studio, online fashion Pakistan, men's wear Pakistan, women's fashion Pakistan, clothing Pakistan, shoes Pakistan, accessories Pakistan, home essentials Pakistan, cash on delivery"
        structuredData={homeStructuredData}
      />
      <main>
        <section
          className="hero hero-editorial"
          aria-roledescription="carousel"
          aria-label="Dhaaga Studio featured collections"
        >
          <img
            key={activeHero.image}
            className="hero-background active"
            src={unsplashImageUrl(activeHero.image, 960)}
            srcSet={[480, 768, 1200, 1600]
              .map((width) => `${unsplashImageUrl(activeHero.image, width)} ${width}w`)
              .join(', ')}
            sizes="(min-width: 1600px) 1600px, 100vw"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            alt=""
            aria-hidden="true"
          />
          <div className="hero-shade" />
          <div className="hero-copy" key={activeSlide}>
            <p className="eyebrow"><Sparkles size={14} /> {activeHero.eyebrow}</p>
            <h1>{activeHero.heading}</h1>
            <p className="hero-description">{activeHero.description}</p>
            {activeHero.link.startsWith('/')
              ? <Link className="primary-button" to={activeHero.link}>{activeHero.linkLabel} <ArrowRight size={17} /></Link>
              : <a className="primary-button" href={activeHero.link}>{activeHero.linkLabel} <ArrowRight size={17} /></a>}
            <div className="hero-note"><span className="note-line" /> Made for your everyday. Made in Pakistan.</div>
          </div>
          <div className="hero-highlights" aria-label="Store highlights">
            <div><strong>{String(departments.length || 10).padStart(2, '0')}</strong><span>Curated departments</span></div>
            <div><strong>COD</strong><span>Cash on delivery</span></div>
          </div>
          <div className="hero-caption"><span>THE DHAAGA EDIT</span><strong>{activeHero.caption}</strong><ArrowUpRight size={18} /></div>
          <div className="hero-carousel-controls" aria-label="Choose a featured poster">
            <button type="button" aria-label="Previous poster" onClick={() => showSlide(activeSlide - 1)}><ArrowLeft size={15} /></button>
            {heroSlides.map((slide, index) => (
              <button
                type="button"
                key={slide.image}
                className={index === activeSlide ? 'active' : ''}
                aria-label={`Show poster ${index + 1}`}
                aria-current={index === activeSlide ? 'true' : undefined}
                onClick={() => showSlide(index)}
              />
            ))}
            <button type="button" aria-label="Next poster" onClick={() => showSlide(activeSlide + 1)}><ArrowRight size={15} /></button>
          </div>
          <a className="scroll-cue" href="#shop" aria-label="Scroll to collection"><ArrowDown size={16} /> Discover the collection</a>
          {departments.length > 0 && (
            <div className="hero-featured">
              <div className="hero-featured-heading">
                <span>Featured collections</span>
                <a href="#departments">Browse all departments <ArrowUpRight size={13} /></a>
              </div>
              <div className="hero-featured-grid">
                {departments.slice(0, 5).map((department) => (
                  <Link
                    className="hero-featured-card"
                    to={`/departments/${department.slug}`}
                    key={department.slug}
                  >
                    <img
                      src={unsplashImageUrl(department.image, 320, 190, 75)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span>{department.name}</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        <ProductGrid
          onBuyNow={handleBuyNow}
          eyebrow="Customer favourites"
          heading="Top Selling"
          description="The products customers have ordered most, ranked by completed and confirmed sales."
          showCategoryFilters={false}
          onlyTopSelling
          showSalesCount
          maxProducts={6}
          viewAllPath="/top-selling"
          sectionId="top-selling"
          emptyTitle="Your next favourite is on its way"
          emptyDescription="Top sellers will appear here as soon as customers complete their orders."
        />

        <section className="promise-strip" aria-label="Our promises">
          <div><Leaf size={19} /><span>Thoughtfully selected finds</span></div>
          <div><PackageCheck size={19} /><span>Cash on delivery</span></div>
          <div><Sparkles size={19} /><span>Made for everyday living</span></div>
        </section>

        <div className="editorial-marquee" aria-label="Everyday style, made in Pakistan">
          <div className="editorial-marquee-track" aria-hidden="true">
            {[0, 1].map((repeat) => (
              <div className="editorial-marquee-set" key={repeat}>
                <span>Everyday essentials</span><i />
                <span>Made in Pakistan</span><i />
                <span>Style that feels like you</span><i />
                <span>Ready for every day</span><i />
              </div>
            ))}
          </div>
        </div>

        <section
          className="department-showcase"
          id="departments"
          aria-label="Shop by department"
          onMouseEnter={() => setDepartmentRotationPaused(true)}
          onMouseLeave={(event) => setDepartmentRotationPaused(event.currentTarget.contains(document.activeElement))}
          onFocusCapture={() => setDepartmentRotationPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(':hover')) {
              setDepartmentRotationPaused(false)
            }
          }}
          onTouchStart={(event) => {
            departmentTouchStart.current = event.touches[0].clientX
            setDepartmentRotationPaused(true)
          }}
          onTouchEnd={finishDepartmentSwipe}
          onTouchCancel={finishDepartmentSwipe}
        >
          <div className="department-showcase-title department-section-title">
            <div>
              <p className="eyebrow">Browse department categories</p>
              <h2>Choose your category.</h2>
              <small>Browse fashion, home, and everyday essentials by category.</small>
            </div>
          </div>
          {departmentError && <p className="notice-box" role="status">{departmentError}</p>}
          <div className="department-showcase-carousel" role="region" aria-roledescription="carousel" aria-label="Browse store departments">
            <div className="department-showcase-stage" ref={departmentStageRef}>
              {departments.map((department, index) => {
                const rawOffset = (index - activeDepartment + departments.length) % departments.length
                const offset = rawOffset > departments.length / 2 ? rawOffset - departments.length : rawOffset
                const position = offset === 0 ? 'center' : Math.abs(offset) === 1 ? (offset < 0 ? 'left' : 'right') : 'hidden'
                return (
                  <Link
                    className={`department-showcase-card department-showcase-card-${department.slug} is-${position}`}
                    to={`/departments/${department.slug}`}
                    key={department.slug}
                    style={{ '--department-card-delay': `${index * 75}ms` }}
                    aria-current={position === 'center' ? 'true' : undefined}
                    tabIndex={position === 'hidden' ? -1 : undefined}
                    onMouseEnter={() => { if (position !== 'center') setActiveDepartment(index) }}
                    onFocus={() => { if (position !== 'center') setActiveDepartment(index) }}
                  >
                    <span className="department-showcase-index" aria-label={`Department ${index + 1} of ${departments.length}`}>
                      <span className="department-showcase-index-current">{String(index + 1).padStart(2, '0')}</span>
                      <span className="department-showcase-index-total">/ {String(departments.length).padStart(2, '0')}</span>
                      <span className="department-showcase-index-track"><span style={{ width: `${((index + 1) / departments.length) * 100}%` }} /></span>
                    </span>
                    <span className="department-showcase-art">
                      <span className="department-showcase-art-fallback" aria-hidden="true"><Sparkles size={38} /></span>
                      {position !== 'hidden' && (
                        <img
                          src={unsplashImageUrl(department.image, 320, 320, 75)}
                          alt=""
                          loading="lazy"
                          fetchPriority="low"
                          decoding="async"
                          onError={(event) => { event.currentTarget.style.display = 'none' }}
                        />
                      )}
                    </span>
                    <span className="department-showcase-caption">
                      <strong>{department.name}</strong>
                      <small>{department.subcategories.length} curated collections</small>
                    </span>
                    <span className="department-showcase-arrow"><ArrowUpRight size={18} /></span>
                  </Link>
                )
              })}
            </div>
            {departments.length > 1 && (
              <div className="department-carousel-navigation">
                <button className="department-carousel-control" type="button" aria-label="Previous department" onClick={() => moveDepartment(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <div className="department-carousel-pagination" aria-label="Choose a department">
                  {departments.map((department, index) => (
                    <button
                      type="button"
                      key={department.slug}
                      className={index === activeDepartment ? 'active' : ''}
                      aria-label={`Show ${department.name}`}
                      aria-current={index === activeDepartment ? 'true' : undefined}
                      onClick={() => setActiveDepartment(index)}
                    />
                  ))}
                </div>
                <button className="department-carousel-control" type="button" aria-label="Next department" onClick={() => moveDepartment(1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </section>

        <ProductGrid
          onBuyNow={handleBuyNow}
          eyebrow="Limited-time offers"
          heading="Hot Sale"
          description="Limited-time offers on selected pieces. When the timer ends, regular prices return."
          showCategoryFilters={false}
          onlyHotSale
          maxProducts={6}
          hideWhenEmpty
          viewAllPath="/hot-sale"
          sectionId="hot-sale"
        />
        <ProductGrid
          onBuyNow={handleBuyNow}
          eyebrow="Hand-picked favourites"
          heading="Most Recommended"
          description="A curated selection of clothing and accessories loved by our store team."
          showCategoryFilters={false}
          onlyFeatured
          maxProducts={6}
          hideWhenEmpty
          viewAllPath="/most-recommended"
          sectionId="most-recommended"
        />
        <ProductGrid onBuyNow={handleBuyNow} showCategoryFilters={false} />

        <section className="home-guides" aria-labelledby="home-guides-heading">
          <div className="home-guides-heading">
            <p className="eyebrow">The Dhaaga Journal</p>
            <h2 id="home-guides-heading">Helpful ideas for everyday life.</h2>
            <p>Practical notes on choosing clothes, styling your wardrobe and organizing your home.</p>
          </div>
          <div className="home-guides-grid">
            {guides.map((guide) => (
              <article className="home-guide-card" key={guide.slug}>
                <span>{guide.readingTime}</span>
                <h3><Link to={`/guides/${guide.slug}`}>{guide.title}</Link></h3>
                <p>{guide.summary}</p>
                <Link className="home-guide-link" to={`/guides/${guide.slug}`}>Read the guide <ArrowRight size={14} /></Link>
              </article>
            ))}
          </div>
          <Link className="home-guides-all" to="/guides">Explore all guides <ArrowUpRight size={15} /></Link>
        </section>

        <section className="seo-editorial" aria-labelledby="seo-editorial-heading">
          <article>
            <p className="eyebrow">Everyday style in Pakistan</p>
            <h2 id="seo-editorial-heading">Fashion and essentials chosen for real life.</h2>
            <p>Dhaaga Studio brings together practical clothing, shoes, accessories and home essentials for customers across Pakistan. Explore wearable colours, easy fits and everyday pieces that work for work, family gatherings, university, travel and relaxed weekends.</p>
            <p>Use department and collection filters to find the right size, colour and category quickly. Product pages include available sizes, stock information, prices and delivery details so you can compare items before adding them to your cart.</p>
          </article>
          <article>
            <p className="eyebrow">Simple online shopping</p>
            <h2>Compare, choose and order with confidence.</h2>
            <p>Browse new arrivals, top-selling products, featured collections and limited-time hot-sale offers. Check product descriptions and care details, then add your preferred size or colour to the cart. Cash-on-delivery availability and order updates are shown throughout checkout and in your account.</p>
            <p>For help with product choices, order status, delivery or returns, visit the customer care section or contact the Dhaaga Studio support team before placing your order.</p>
          </article>
        </section>

        <CustomerCareSection />
      </main>
    </StoreLayout>
  )
}

export default Home
