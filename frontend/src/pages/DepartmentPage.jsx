import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import ProductGrid from '../components/ProductGrid'
import SeoMetadata from '../components/SeoMetadata'
import StoreLayout from '../components/StoreLayout'
import useAuth from '../context/useAuth'
import { apiRequest } from '../lib/api'

const DepartmentPage = () => {
  const { departmentSlug, subcategorySlug } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const handleBuyNow = (product) => {
    const checkoutPath = `/checkout?product=${encodeURIComponent(product.slug)}`
    navigate(user ? checkoutPath : `/login?redirect=${encodeURIComponent(checkoutPath)}`)
  }

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/products/categories', { signal: controller.signal })
      .then(setDepartments)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  if (loading) {
    return <StoreLayout><main className="department-loading"><span className="department-loading-mark" />Preparing your collection…</main></StoreLayout>
  }
  if (error) {
    return <StoreLayout><main className="department-error" role="alert">{error}</main></StoreLayout>
  }

  const department = departments.find((item) => item.slug === departmentSlug)
  if (!department) return <Navigate to="/" replace />

  const selectedSubcategory = department.subcategories.find((item) => item.slug === subcategorySlug)
  if (subcategorySlug && !selectedSubcategory) return <Navigate to={`/departments/${department.slug}`} replace />

  const allowedCategories = selectedSubcategory
    ? [selectedSubcategory.name]
    : department.subcategories.map(({ name }) => name)

  return (
    <StoreLayout>
      <SeoMetadata
        title={`${selectedSubcategory?.name || department.name} Online in Pakistan | Dhaaga Studio`}
        description={`Shop ${selectedSubcategory?.name || department.name} online in Pakistan at Dhaaga Studio. ${department.description || ''}`}
      />
      <main className="department-page">
        <section className="department-intro">
          {selectedSubcategory ? (
            <Link className="department-back-link" to={`/departments/${department.slug}`}>
              <ArrowLeft size={15} /> Back to categories
            </Link>
          ) : (
            <Link className="department-back-link" to="/">All departments <ArrowUpRight size={15} /></Link>
          )}
          <div className="department-intro-copy">
            <p className="eyebrow">The Dhaaga edit · {department.name}</p>
            <h1>{selectedSubcategory?.name || department.name}</h1>
            <p>{department.description}</p>
            <a className="department-explore-link" href="#department-products">Explore the edit <ArrowRight size={16} /></a>
          </div>
        </section>

        <section className="department-categories" aria-label={`${department.name} category navigation`}>
          {selectedSubcategory ? (
            <div className="department-selected-title">
              <div>
                <span className="department-selected-eyebrow">NOW EXPLORING · {department.name}</span>
                <h2>{selectedSubcategory.name}</h2>
                <p>Explore the {selectedSubcategory.name.toLowerCase()} collection below.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="department-section-title">
                <div>
                  <p className="eyebrow">Browse department categories</p>
                  <h2>Choose your category.</h2>
                  <small>Pick a collection to explore.</small>
                </div>
              </div>
              <div className="department-category-grid department-category-wheel" aria-label={`${department.name} subcategories`}>
                <span className="department-wheel-center">
                  <small>MAIN CATEGORY</small>
                  <strong>{department.name}</strong>
                  <span>{department.subcategories.length} curated collections</span>
                  <a href="#department-products">Explore all <ArrowUpRight size={13} /></a>
                </span>
                {department.subcategories.map((subcategory, index) => {
                  const angle = -90 + (index * 360) / department.subcategories.length
                  const counterAngle = 90 - (index * 360) / department.subcategories.length
                  return (
                    <Link
                      className="department-category-card"
                      to={`/departments/${department.slug}/${subcategory.slug}`}
                      key={subcategory.slug}
                      style={{
                        '--category-angle': `${angle}deg`,
                        '--category-counter-angle': `${counterAngle}deg`,
                        '--department-card-delay': `${index * 70}ms`,
                      }}
                    >
                      <span className="department-category-node">
                        <span className="department-category-image-wrap">
                          <span className="department-category-orbit" aria-hidden="true" />
                          <img
                            className="department-category-image"
                            src={`https://images.unsplash.com/${subcategory.image}?auto=format&fit=crop&w=360&h=360&q=75`}
                            srcSet={[96, 160, 240, 360]
                              .map((width) => `https://images.unsplash.com/${subcategory.image}?auto=format&fit=crop&w=${width}&h=${width}&q=75 ${width}w`)
                              .join(', ')}
                            sizes="(max-width: 700px) 32px, (max-width: 1000px) 49px, 56px"
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </span>
                        <span className="department-category-copy">
                          <span className="department-category-index">SUBCATEGORY · {String(index + 1).padStart(2, '0')}</span>
                          <strong>{subcategory.name}</strong>
                          <span className="department-category-explore">Explore collection <ArrowUpRight size={13} /></span>
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            </>
          )}
        </section>

        <ProductGrid
          key={`${department.slug}-${subcategorySlug || 'all'}`}
          onBuyNow={handleBuyNow}
          departmentSlug={department.slug}
          allowedCategories={allowedCategories}
          showCategoryFilters={false}
          eyebrow={selectedSubcategory?.name || department.name}
          heading={selectedSubcategory ? `The ${selectedSubcategory.name} edit.` : 'Choose your collection.'}
          description={selectedSubcategory
            ? `Thoughtfully selected ${selectedSubcategory.name.toLowerCase()} for your everyday.`
            : department.description}
          emptyTitle="A new edit is on its way"
          emptyDescription="This category is ready for its first products. Check back soon."
          sectionId="department-products"
        />
      </main>
    </StoreLayout>
  )
}

export default DepartmentPage
