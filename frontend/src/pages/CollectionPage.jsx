import { ArrowRight } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import ProductGrid from '../components/ProductGrid'
import StoreLayout from '../components/StoreLayout'
import useAuth from '../context/useAuth'

const collections = {
  't-shirts': {
    title: 'T-shirts',
    eyebrow: 'The everyday edit',
    description: 'Easy-to-wear cotton essentials, designed for comfort from the first wear to the last.',
    categories: ['T-Shirts'],
    image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1400&q=85',
  },
  shirts: {
    title: 'Shirts',
    eyebrow: 'Easy, refined layers',
    description: 'Breathable everyday shirts with relaxed fits and thoughtful finishing.',
    categories: ['Shirts'],
    image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1400&q=85',
  },
  hoodies: {
    title: 'Hoodies',
    eyebrow: 'Soft everyday comfort',
    description: 'Comfort-first layers in soft fleece, made for slow mornings and late evenings.',
    categories: ['Hoodies'],
    image: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1400&q=85',
  },
  shoes: {
    title: 'Shoes',
    eyebrow: 'Made to move in',
    description: 'Everyday sneakers that balance cushioned comfort with versatile street style.',
    categories: ['Shoes'],
    image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1400&q=85',
  },
  caps: {
    title: 'Caps',
    eyebrow: 'The finishing touch',
    description: 'Easy-fitting everyday caps in breathable fabrics and clean, considered shapes.',
    categories: ['Caps'],
    image: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1400&q=85',
  },
  sunglasses: {
    title: 'Sunglasses',
    eyebrow: 'Everyday sun style',
    description: 'Lightweight frames with UV400 protection for bright days and easy styling.',
    categories: ['Sunglasses'],
    image: 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=1400&q=85',
  },
  'hot-sale': {
    title: 'Hot Sale',
    eyebrow: 'Limited-time offers',
    description: 'Shop selected styles at special prices while these limited-time offers are here.',
    image: 'https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=1400&q=85',
    onlyHotSale: true,
  },
  'most-recommended': {
    title: 'Most Recommended',
    eyebrow: 'Hand-picked favourites',
    description: 'A curated selection of clothing and accessories loved by our store team.',
    image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1400&q=85',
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
      <main className="collection-page">
        <section className="collection-hero">
          <img src={collection.image} alt="" />
          <div className="collection-hero-overlay" />
          <div className="collection-hero-copy">
            <p className="eyebrow">{collection.eyebrow}</p>
            <h1>{collection.title}</h1>
            <p>{collection.description}</p>
            <a className="primary-button" href="#shop">Explore {collection.title.toLowerCase()} <ArrowRight size={16} /></a>
          </div>
          <Link className="collection-back" to="/">Dhaaga / Collections</Link>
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
          showPriceFilter={!collection.onlyHotSale && !collection.onlyFeatured}
          onlyHotSale={collection.onlyHotSale}
          onlyFeatured={collection.onlyFeatured}
          tickerType={collection.onlyHotSale ? 'sale' : collection.onlyFeatured ? 'recommended' : 'collection'}
        />
      </main>
    </StoreLayout>
  )
}

export default CollectionPage
