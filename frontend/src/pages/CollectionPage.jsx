import { ArrowRight } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import ProductGrid from '../components/ProductGrid'
import SeoMetadata from '../components/SeoMetadata'
import StoreLayout from '../components/StoreLayout'
import useAuth from '../context/useAuth'

const collections = {
  't-shirts': {
    title: 'T-shirts',
    eyebrow: 'The everyday edit',
    description: 'Easy-to-wear cotton essentials, designed for comfort from the first wear to the last.',
    categories: ['T-Shirts'],
  },
  shirts: {
    title: 'Shirts',
    eyebrow: 'Easy, refined layers',
    description: 'Breathable everyday shirts with relaxed fits and thoughtful finishing.',
    categories: ['Shirts'],
  },
  hoodies: {
    title: 'Hoodies',
    eyebrow: 'Soft everyday comfort',
    description: 'Comfort-first layers in soft fleece, made for slow mornings and late evenings.',
    categories: ['Hoodies'],
  },
  shoes: {
    title: 'Shoes',
    eyebrow: 'Made to move in',
    description: 'Everyday sneakers that balance cushioned comfort with versatile street style.',
    categories: ['Shoes'],
  },
  caps: {
    title: 'Caps',
    eyebrow: 'The finishing touch',
    description: 'Easy-fitting everyday caps in breathable fabrics and clean, considered shapes.',
    categories: ['Caps'],
  },
  sunglasses: {
    title: 'Sunglasses',
    eyebrow: 'Everyday sun style',
    description: 'Lightweight frames with UV400 protection for bright days and easy styling.',
    categories: ['Sunglasses'],
  },
  'hot-sale': {
    title: 'Hot Sale',
    eyebrow: 'Limited-time offers',
    description: 'Shop selected styles at special prices while these limited-time offers are here.',
    onlyHotSale: true,
  },
  'most-recommended': {
    title: 'Most Recommended',
    eyebrow: 'Hand-picked favourites',
    description: 'A curated selection of clothing and accessories loved by our store team.',
    onlyFeatured: true,
  },
  'top-selling': {
    title: 'Top Selling',
    eyebrow: 'Loved by our customers',
    description: 'The products customers have ordered most, ranked by completed and confirmed orders.',
    onlyTopSelling: true,
  },
  trending: {
    title: 'Trending',
    eyebrow: 'Trending over the last 30 days',
    description: 'Products ranked by recorded quantities in qualifying orders placed during the last 30 days.',
    onlyTrending: true,
  },
  'new-arrivals': {
    title: 'New Arrivals',
    eyebrow: 'Just added',
    description: 'The newest approved products, ordered by their catalog creation date.',
    onlyNewArrivals: true,
  },
  featured: {
    title: 'Featured',
    eyebrow: 'Selected by the store',
    description: 'Products explicitly marked as featured in the approved catalog.',
    onlyFeatured: true,
  },
}

const collectionTags = [
  { slug: 't-shirts', label: 'T-shirts' },
  { slug: 'shirts', label: 'Shirts' },
  { slug: 'hoodies', label: 'Hoodies' },
  { slug: 'shoes', label: 'Shoes' },
  { slug: 'caps', label: 'Caps' },
  { slug: 'sunglasses', label: 'Sunglasses' },
]

const CollectionPage = ({ featuredType }) => {
  const { slug: routeSlug } = useParams()
  const slug = featuredType || routeSlug
  const collection = collections[slug]
  const navigate = useNavigate()
  const { user } = useAuth()

  if (!collection) return <Navigate to="/" replace />

  const handleBuyNow = (product) => {
    const checkoutPath = `/checkout?product=${encodeURIComponent(product.slug)}`
    navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
  }

  return (
    <StoreLayout>
      <SeoMetadata
        title={`${collection.title} Online in Pakistan | Dhaaga Studio`}
        description={`Shop ${collection.title.toLowerCase()} online in Pakistan at Dhaaga Studio. ${collection.description} Compare sizes, colours and prices before ordering.`}
        keywords={`${collection.title}, ${collection.title} Pakistan, buy ${collection.title.toLowerCase()} online, Dhaaga Studio, fashion Pakistan, cash on delivery`}
      />
      <main className="collection-page">
        <section className="collection-intro">
          <Link className="collection-back" to="/">Dhaaga / Collections</Link>
          <div className="collection-intro-copy">
            <p className="eyebrow">{collection.eyebrow}</p>
            <h1>{collection.title}</h1>
            <p>{collection.description}</p>
            <a className="collection-explore-link" href="#shop">Explore {collection.title.toLowerCase()} <ArrowRight size={16} /></a>
          </div>
        </section>
        {!featuredType && (
          <nav className="collection-tags" aria-label="Product categories">
            {collectionTags.map((tag) => (
              <Link className={tag.slug === slug ? 'collection-tag active' : 'collection-tag'} to={`/collections/${tag.slug}`} key={tag.slug}>
                {tag.label}
              </Link>
            ))}
          </nav>
        )}
        <ProductGrid
          key={slug}
          onBuyNow={handleBuyNow}
          allowedCategories={collection.categories}
          eyebrow={collection.eyebrow}
          heading="Choose your collection."
          description={collection.description}
          showPriceFilter={!collection.onlyHotSale && !collection.onlyFeatured && !collection.onlyTopSelling}
          showSort={!collection.onlyTopSelling}
          onlyHotSale={collection.onlyHotSale}
          onlyFeatured={collection.onlyFeatured}
          onlyTopSelling={collection.onlyTopSelling}
          onlyTrending={collection.onlyTrending}
          onlyNewArrivals={collection.onlyNewArrivals}
          showSalesCount={collection.onlyTopSelling}
        />
      </main>
    </StoreLayout>
  )
}

export default CollectionPage
