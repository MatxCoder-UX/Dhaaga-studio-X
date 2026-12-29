import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Clock3 } from 'lucide-react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import SeoMetadata from '../components/SeoMetadata'
import StoreLayout from '../components/StoreLayout'
import guides from '../data/guides'
import { createArticleStructuredData } from '../lib/seo'

const GuidesPage = () => {
  const { slug } = useParams()
  const location = useLocation()
  const guide = slug ? guides.find((item) => item.slug === slug) : null

  if (slug && !guide) return <Navigate to="/guides" replace />

  const structuredData = guide
    ? createArticleStructuredData(guide, location.pathname)
    : null
  const title = guide
    ? `${guide.title} | Dhaaga Studio Journal`
    : 'Style & Home Guides | Dhaaga Studio Journal'
  const description = guide
    ? guide.summary
    : 'Practical guides from Dhaaga Studio on clothing, everyday style and organizing your home.'

  return (
    <StoreLayout>
      <SeoMetadata
        title={title}
        description={description}
        keywords={guide
          ? `${guide.title}, style guide Pakistan, Dhaaga Studio Journal, clothing care, everyday fashion`
          : 'style guides Pakistan, clothing guide, wardrobe guide, home organization guide, Dhaaga Studio Journal'}
        structuredData={structuredData}
        type={guide ? 'article' : 'website'}
      />
      <main className="guides-page">
        <Link className={`guides-back-link${guide ? ' guides-article-back-link' : ''}`} to={guide ? '/guides' : '/'}>
          <ArrowLeft size={15} /> {guide ? 'All guides' : 'Dhaaga Studio'}
        </Link>
        {guide ? (
          <article className="guide-article">
            <header className="guides-hero guides-article-hero">
              <p className="eyebrow guides-article-kicker">Dhaaga Studio Journal</p>
              <h1>{guide.title}</h1>
              <p className="guides-summary">{guide.summary}</p>
              <div className="guide-article-meta">
                <span className="guide-reading-time"><Clock3 size={14} aria-hidden="true" /> {guide.readingTime}</span>
                <time dateTime={guide.publishedAt}>
                  <CalendarDays size={14} aria-hidden="true" />
                  {new Intl.DateTimeFormat('en-PK', { dateStyle: 'long' }).format(new Date(`${guide.publishedAt}T12:00:00`))}
                </time>
              </div>
            </header>
            <div className="guide-content">
              <p className="guide-intro">{guide.intro}</p>
              {guide.sections.map((section) => (
                <section key={section.heading}>
                  <h2>{section.heading}</h2>
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </section>
              ))}
              <Link className="guide-related-link" to={guide.relatedUrl}>
                {guide.relatedLabel} <ArrowUpRight size={16} />
              </Link>
            </div>
          </article>
        ) : (
          <section aria-labelledby="guides-heading">
            <header className="guides-hero">
              <p className="eyebrow">Ideas for everyday living</p>
              <h1 id="guides-heading">The Dhaaga <em>Journal.</em></h1>
              <p className="guides-summary">
                Straightforward ideas for choosing clothes, building everyday outfits and making home spaces work better.
              </p>
            </header>
            <div className="guides-grid">
              {guides.map((item) => (
                <article className="guide-card" key={item.slug}>
                  <p className="eyebrow">{item.readingTime}</p>
                  <h2><Link to={`/guides/${item.slug}`}>{item.title}</Link></h2>
                  <p>{item.summary}</p>
                  <Link className="guide-card-link" to={`/guides/${item.slug}`}>
                    Read the guide <ArrowRight size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </StoreLayout>
  )
}

export default GuidesPage
