import productDepartments from './productDepartments.js'

const demoDepartments = [
  'electronics-devices',
  'electronic-accessories',
  'fashion',
  'health-beauty',
  'home-lifestyle',
  'tv-home-appliances',
  'groceries-pets',
  'mother-baby',
  'sports-outdoors',
  'automotive-motorbike',
  'media-music-books',
]

const styles = ['Everyday', 'Classic', 'Compact', 'Smart', 'Premium', 'Travel-Ready']
const priceRanges = [
  [15000, 110000],
  [900, 15000],
  [1000, 18000],
  [500, 10000],
  [1000, 50000],
  [15000, 250000],
  [250, 8000],
  [500, 25000],
  [700, 50000],
  [700, 45000],
  [250, 25000],
]
const imageUrl = (photoId) => (
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1000&q=85`
)

const demoCatalogProducts = demoDepartments.flatMap((departmentSlug, departmentIndex) => {
  const department = productDepartments.find(({ slug }) => slug === departmentSlug)
  const [minimumPrice, maximumPrice] = priceRanges[departmentIndex]
  const productCount = departmentIndex < 7 ? 34 : 33
  const products = Array.from({ length: productCount }, (_, index) => {
    const subcategory = department.subcategories[index % department.subcategories.length]
    const style = styles[Math.floor(index / department.subcategories.length)]
    const name = `${style} ${subcategory.name}`
    const slug = `demo-${departmentSlug}-${subcategory.slug}-${style.toLowerCase()}`
    const price = Math.round((minimumPrice + ((maximumPrice - minimumPrice) * (index % 11)) / 10) / 100) * 100

    return {
      name,
      slug,
      description: `Demo listing for ${subcategory.name.toLowerCase()}. Product details, price, and availability are examples and must be replaced with verified seller information.`,
      features: ['Example product listing', 'Replace with verified product specifications', 'Illustrative category image'],
      uses: [`Example ${subcategory.name.toLowerCase()} listing`],
      material: 'Demo listing — confirm product specifications before sale.',
      dimensions: 'Example listing — dimensions not verified.',
      careInstructions: 'Demo listing — replace with verified care instructions.',
      department: department.slug,
      category: subcategory.name,
      brand: 'Dhaaga Demo',
      imageUrl: imageUrl(subcategory.image),
      catalogImageVersion: 1,
      price,
      compareAtPrice: 0,
      stock: 4 + (index % 17),
      rating: Number((4.5 + (index % 5) * 0.1).toFixed(1)),
      isActive: true,
      isFeatured: false,
      isDemoProduct: true,
    }
  })

  return products
})

export default demoCatalogProducts
