import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Archive,
  ArrowUpRight,
  AlertTriangle,
  AtSign,
  BadgePercent,
  ClipboardList,
  Contact,
  CalendarDays,
  Check,
  Clock3,
  CircleDollarSign,
  Eye,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Send,
  Star,
  Tag,
  Trash2,
  Users,
  UserCheck,
  UserX,
  X,
} from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppLoader from '../components/AppLoader'
import AuthTransition from '../components/AuthTransition'
import BrandLogo from '../components/BrandLogo'
import FeedbackMessage from '../components/FeedbackMessage'
import ImageCropUploader from '../components/ImageCropUploader'
import useAuth from '../context/useAuth'
import { apiRequest, formatPrice, getProductCategories, resolveMediaUrl } from '../lib/api'
import { getWhatsAppUrl } from '../lib/contact'
import { productColorOptions } from '../lib/productOptions'
import { formatSaleCountdown, getSaleStatus, useSaleClock } from '../lib/sales'

const emptyProduct = {
  name: '',
  department: 'menswear',
  category: '',
  brand: 'Dhaaga',
  description: '',
  seoTitle: '',
  seoDescription: '',
  tags: '',
  features: '',
  uses: '',
  material: '',
  dimensions: '',
  careInstructions: '',
  colors: [],
  sizes: '',
  imageUrl: '',
  images: [],
  price: '',
  compareAtPrice: '',
  stock: '',
  isFeatured: false,
  isHotSale: false,
  saleDiscountPercent: '',
  saleStartsAt: '',
  saleEndsAt: '',
  isActive: true,
}

const emptyContactSettings = {
  contactEmail: '',
  phoneNumber: '',
  whatsappNumber: '',
  tiktokUrl: '',
  instagramUrl: '',
  easypaisaAccountName: '',
  easypaisaAccountNumber: '',
  jazzcashAccountName: '',
  jazzcashAccountNumber: '',
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  bankIban: '',
}

const emptyCoupon = { code: '', discountPercent: '', expiresAt: '', productIds: [] }

const statusTransitions = {
  pending: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

const LOW_STOCK_THRESHOLD = 5
const adminNavigation = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'products', label: 'Products', icon: Package },
  { key: 'sellerRequests', label: 'Seller Requests', icon: ClipboardList },
  { key: 'sales', label: 'Daily sales', icon: CalendarDays },
  { key: 'productSales', label: 'Product sales', icon: BadgePercent },
  { key: 'suppliers', label: 'Supplier purchases', icon: ReceiptText },
  { key: 'coupons', label: 'Coupons', icon: Tag },
  { key: 'cookieConsent', label: 'Cookie consent', icon: ShieldCheck },
  { key: 'orders', label: 'Orders', icon: ClipboardList },
  { key: 'settlements', label: 'Seller settlements', icon: CircleDollarSign },
  { key: 'complaints', label: 'Complaints', icon: MessageCircle },
  { key: 'reviews', label: 'Customer reviews', icon: Star },
  { key: 'customers', label: 'Customers & sellers', icon: Users },
  { key: 'archived', label: 'Archived customers', icon: Archive },
  { key: 'contact', label: 'Contact details', icon: Contact },
]
const formatDate = (date) => date ? new Date(date).toLocaleString() : 'Not yet'
const formatComplaintDate = (date) => {
  if (!date) return 'Not recorded'
  const timestamp = new Date(date)
  return Number.isNaN(timestamp.getTime())
    ? 'Not recorded'
    : new Intl.DateTimeFormat('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Karachi',
    }).format(timestamp)
}
const localDateTimeValue = (date = new Date()) => (
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
)
const pakistanDateValue = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}
const pakistanDateTimeValue = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}
const pakistanDateTimeToIso = (value) => new Date(`${value}:00+05:00`).toISOString()
const createEmptySaleForm = () => {
  const startsAt = new Date(Date.now() + 60000)
  startsAt.setSeconds(0, 0)
  return {
    productId: '',
    productSearch: '',
    productSearchOpen: false,
    discountPercent: '',
    startsAt: pakistanDateTimeValue(startsAt),
    endsAt: pakistanDateTimeValue(new Date(startsAt.getTime() + 86400000)),
  }
}
const emptyPurchaseForm = () => ({
  supplierName: '',
  supplierPhone: '',
  supplierEmail: '',
  invoiceNumber: '',
  purchasedAt: localDateTimeValue(),
  amountPaid: '0',
  paymentMethod: 'cash',
  paymentReference: '',
  notes: '',
  items: [{ productId: '', quantity: '1', unitCost: '', productSearch: '', productSearchOpen: false }],
})

const fetchAdminData = () => Promise.all([
  apiRequest('/admin/overview', { auth: true }),
  apiRequest('/products/admin', { auth: true }),
  apiRequest('/auth/admin/users', { auth: true }),
  apiRequest('/auth/admin/users?status=archived', { auth: true }),
  apiRequest('/orders/admin', { auth: true }),
  apiRequest('/reviews/admin', { auth: true }),
])

const SaleScheduleStatus = ({ startsAt, endsAt }) => {
  const [now, setNow] = useState(() => Date.now())
  const start = Date.parse(startsAt || '')
  const end = Date.parse(endsAt || '')

  useEffect(() => {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= Date.now()) return undefined
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [startsAt, endsAt, start, end])

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return <p className="sale-schedule-status">Choose a valid start and end time to preview the sale.</p>
  }
  if (now < start) {
    return <p className="sale-schedule-status sale-schedule-upcoming"><CalendarDays size={14} /> Sale starts in {formatSaleCountdown(Math.ceil((start - now) / 1000))}</p>
  }
  if (now < end) {
    return <p className="sale-schedule-status sale-schedule-live"><CircleDollarSign size={14} /> Sale is live · ends in {formatSaleCountdown(Math.ceil((end - now) / 1000))}</p>
  }
  return <p className="sale-schedule-status">Sale ended. The regular product price is shown.</p>
}

const AdminDashboard = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user, logout } = useAuth()
  const requestedSection = searchParams.get('section')
  const activeSection = adminNavigation.some(({ key }) => key === requestedSection)
    ? requestedSection
    : 'overview'
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [overview, setOverview] = useState(null)
  const [products, setProducts] = useState([])
  const [productCatalogSearch, setProductCatalogSearch] = useState('')
  const [productPage, setProductPage] = useState(1)
  const [approvalSearch, setApprovalSearch] = useState('')
  const [departmentCatalog, setDepartmentCatalog] = useState([])
  const [departmentCatalogLoading, setDepartmentCatalogLoading] = useState(true)
  const [categoryRequests, setCategoryRequests] = useState([])
  const [users, setUsers] = useState([])
  const [archivedUsers, setArchivedUsers] = useState([])
  const [orders, setOrders] = useState([])
  const [reviews, setReviews] = useState([])
  const [complaints, setComplaints] = useState([])
  const [complaintReplies, setComplaintReplies] = useState({})
  const [complaintContactMethods, setComplaintContactMethods] = useState({})
  const [openComplaintIds, setOpenComplaintIds] = useState({})
  const [complaintLoading, setComplaintLoading] = useState(false)
  const [complaintWorkingId, setComplaintWorkingId] = useState('')
  const [pendingComplaintCount, setPendingComplaintCount] = useState(0)
  const [marketplaceSettlements, setMarketplaceSettlements] = useState([])
  const [settlementLoading, setSettlementLoading] = useState(false)
  const [settlementSaving, setSettlementSaving] = useState(false)
  const [settlementEditor, setSettlementEditor] = useState(null)
  const [settlementForm, setSettlementForm] = useState({
    paymentMethod: 'bank_transfer',
    paymentReference: '',
    notes: '',
  })
  const [editor, setEditor] = useState(null)
  const [form, setForm] = useState(emptyProduct)
  const [userEditor, setUserEditor] = useState(null)
  const [userForm, setUserForm] = useState({ name: '', username: '', email: '', password: '' })
  const [customerDetails, setCustomerDetails] = useState(null)
  const [productDetails, setProductDetails] = useState(null)
  const [rejectionEditor, setRejectionEditor] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [deletingUser, setDeletingUser] = useState(null)
  const [deleteMode, setDeleteMode] = useState('archive')
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [contactForm, setContactForm] = useState(emptyContactSettings)
  const [contactLoading, setContactLoading] = useState(false)
  const [contactSaving, setContactSaving] = useState(false)
  const [emailTesting, setEmailTesting] = useState(false)
  const [coupons, setCoupons] = useState([])
  const [couponForm, setCouponForm] = useState(emptyCoupon)
  const [couponProductSearch, setCouponProductSearch] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponSaving, setCouponSaving] = useState(false)
  const [productSales, setProductSales] = useState([])
  const [saleForm, setSaleForm] = useState(createEmptySaleForm)
  const [saleLoading, setSaleLoading] = useState(false)
  const [saleSaving, setSaleSaving] = useState(false)
  const [cookieConsentReport, setCookieConsentReport] = useState(null)
  const [cookieConsentLoading, setCookieConsentLoading] = useState(false)
  const [overviewSales, setOverviewSales] = useState(null)
  const [overviewSalesLoading, setOverviewSalesLoading] = useState(true)
  const [activeOverviewSalesDate, setActiveOverviewSalesDate] = useState('')
  const [dailySales, setDailySales] = useState(null)
  const [salesFrom, setSalesFrom] = useState(() => pakistanDateValue(new Date(Date.now() - 6 * 86400000)))
  const [salesTo, setSalesTo] = useState(() => pakistanDateValue())
  const [salesLoading, setSalesLoading] = useState(false)
  const [supplierPurchases, setSupplierPurchases] = useState([])
  const [purchaseForm, setPurchaseForm] = useState(emptyPurchaseForm)
  const [purchaseLoading, setPurchaseLoading] = useState(false)
  const [paymentPurchase, setPaymentPurchase] = useState(null)
  const [supplierPayment, setSupplierPayment] = useState({ amount: '', method: 'cash', reference: '' })
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [isWorking, setIsWorking] = useState(false)
  const [isSectionLoading, setIsSectionLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [signOutActive, setSignOutActive] = useState(false)
  const sectionTimer = useRef(null)
  const saleNow = useSaleClock(products, 30_000)
  const regularPrice = Number(form.price)
  const discount = Number(form.saleDiscountPercent)
  const salePrice = regularPrice * (100 - discount) / 100
  const toggleProductColor = (option) => {
    setForm((current) => {
      const alreadySelected = current.colors.some((color) => color.name === option.name)
      return {
        ...current,
        colors: alreadySelected
          ? current.colors.filter((color) => color.name !== option.name)
          : [...current.colors, { ...option, isAvailable: true }],
      }
    })
  }
  const setProductColorAvailability = (colorName, isAvailable) => {
    setForm((current) => ({
      ...current,
      colors: current.colors.map((color) => (
        color.name === colorName ? { ...color, isAvailable } : color
      )),
    }))
  }
  const reviewProduct = async (product, status) => {
    if (status === 'rejected') {
      setRejectionEditor(product)
      setRejectionReason(product.rejectionReason || '')
      setError('')
      setNotice('')
      return
    }
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/products/admin/${product._id}/approval`, {
        method: 'PATCH',
        auth: true,
        body: {
          status,
        },
      })
      setProducts((current) => current.map((item) => item._id === product._id ? data.product : item))
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }
  const confirmProductRejection = async (event) => {
    event.preventDefault()
    if (!rejectionEditor) return
    const reason = rejectionReason.trim()
    if (reason.length < 5 || reason.length > 500) {
      setError('Enter a clear rejection reason between 5 and 500 characters.')
      return
    }
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/products/admin/${rejectionEditor._id}/approval`, {
        method: 'PATCH',
        auth: true,
        body: { status: 'rejected', rejectionReason: reason },
      })
      setProducts((current) => current.map((item) => item._id === rejectionEditor._id ? data.product : item))
      setNotice(data.message)
      setRejectionEditor(null)
      setRejectionReason('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }
  const openProductDetails = async (product) => {
    setProductDetails({ product, purchases: [], loading: true, error: '' })
    try {
      const purchases = await apiRequest(`/admin/purchases?productId=${encodeURIComponent(product._id)}`, { auth: true })
      setProductDetails((current) => (
        current?.product._id === product._id
          ? { ...current, purchases, loading: false }
          : current
      ))
    } catch (requestError) {
      setProductDetails((current) => (
        current?.product._id === product._id
          ? { ...current, loading: false, error: requestError.message }
          : current
      ))
    }
  }
  const reviewCategoryRequest = async (request, status) => {
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/products/admin/categories/requests/${request._id}`, {
        method: 'PATCH',
        auth: true,
        body: {
          status,
          reviewNote: status === 'rejected' ? 'Please contact the store administrator if you need more details.' : '',
        },
      })
      setCategoryRequests((current) => current.filter((item) => item._id !== request._id))
      setNotice(data.message)
      if (status === 'approved') setDepartmentCatalog(await getProductCategories())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }
  const activeCouponProducts = products.filter((product) => (
    product.isActive && !['pending', 'rejected'].includes(product.approvalStatus)
  ))
  const activeSupplierProducts = useMemo(
    () => products.filter((product) => product.isActive && !['pending', 'rejected'].includes(product.approvalStatus)),
    [products],
  )
  const filteredCouponProducts = activeCouponProducts.filter((product) =>
    product.name.toLowerCase().includes(couponProductSearch.trim().toLowerCase()),
  )
  const saleProductQuery = saleForm.productSearch.trim().toLowerCase()
  const filteredSaleProducts = activeSupplierProducts.filter((product) => (
    saleProductQuery
      && `${product.name} ${product.brand || ''} ${product.category || ''} ${product.department || ''}`
        .toLowerCase()
        .includes(saleProductQuery)
  )).slice(0, 8)
  const selectedSaleProduct = products.find((product) => product._id === saleForm.productId)
  const saleDiscountPercent = Number(saleForm.discountPercent)
  const previewSalePrice = selectedSaleProduct
    ? Math.round((selectedSaleProduct.price * (100 - saleDiscountPercent) / 100 + Number.EPSILON) * 100) / 100
    : 0

  const toggleCouponProduct = (productId) => {
    setCouponForm((current) => ({
      ...current,
      productIds: current.productIds.includes(productId)
        ? current.productIds.filter((id) => id !== productId)
        : [...current.productIds, productId],
    }))
  }

  const loadDashboard = useCallback(async () => {
    try {
      const [overviewData, productData, userData, archivedUserData, orderData, reviewData] = await fetchAdminData()
      setOverview(overviewData)
      setProducts(productData)
      setUsers(userData)
      setArchivedUsers(archivedUserData)
      setOrders(orderData)
      setReviews(reviewData)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchAdminData()
      .then(([overviewData, productData, userData, archivedUserData, orderData, reviewData]) => {
        if (!active) return
        setOverview(overviewData)
        setProducts(productData)
        setUsers(userData)
        setArchivedUsers(archivedUserData)
        setOrders(orderData)
        setReviews(reviewData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const refreshCategoryRequests = () => {
      if (document.visibilityState !== 'visible') return
      apiRequest('/products/admin/categories/requests', { auth: true })
        .then((items) => {
          if (active) setCategoryRequests(items)
        })
        .catch((requestError) => {
          if (active) setError(requestError.message)
        })
    }
    refreshCategoryRequests()
    const timer = window.setInterval(refreshCategoryRequests, 60000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    let active = true
    const refreshComplaintCount = () => {
      if (document.visibilityState !== 'visible') return
      apiRequest('/admin/complaints/count', { auth: true })
        .then(({ count }) => {
          if (active) setPendingComplaintCount(count)
        })
        .catch((requestError) => {
          if (active) setError(requestError.message)
        })
    }
    refreshComplaintCount()
    const timer = window.setInterval(refreshComplaintCount, 60000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    let active = true
    getProductCategories()
      .then((items) => {
        if (active) setDepartmentCatalog(items)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setDepartmentCatalogLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => () => {
    if (sectionTimer.current) window.clearTimeout(sectionTimer.current)
  }, [])

  useEffect(() => {
    if (activeSection !== 'complaints' || (!error && !notice)) return undefined
    const timer = window.setTimeout(() => {
      setError('')
      setNotice('')
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [activeSection, error, notice])

  useEffect(() => {
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      fetchAdminData()
        .then(([overviewData, productData, userData, archivedUserData, orderData, reviewData]) => {
          setOverview(overviewData)
          setProducts(productData)
          setUsers(userData)
          setArchivedUsers(archivedUserData)
          setOrders(orderData)
          setReviews(reviewData)
        })
        .catch((requestError) => setError(requestError.message))
    }, 60000)
    return () => window.clearInterval(refreshTimer)
  }, [])

  useEffect(() => {
    window.addEventListener('alpha-matx-product-updated', loadDashboard)
    return () => window.removeEventListener('alpha-matx-product-updated', loadDashboard)
  }, [loadDashboard])

  const lowStockProducts = useMemo(() => products.filter((product) => (
    product.isActive
    && !['pending', 'rejected'].includes(product.approvalStatus)
    && product.stock <= LOW_STOCK_THRESHOLD
  )), [products])
  const pendingProductCount = useMemo(() => products.filter((product) => (
    product.seller && product.approvalStatus === 'pending'
  )).length, [products])
  const pendingSellerProducts = useMemo(() => products.filter((product) => (
    product.seller && product.approvalStatus === 'pending'
  )).filter((product) => {
    const query = approvalSearch.trim().toLowerCase()
    return !query || `${product.name} ${product.brand || ''} ${product.description || ''} ${product.features?.join(' ') || ''} ${product.uses?.join(' ') || ''} ${product.seller?.name || ''} ${product.seller?.email || ''} ${product.category || ''} ${product.department || ''} ${product.material || ''}`
      .toLowerCase()
      .includes(query)
  }).sort((left, right) => (
    new Date(right.submittedAt || right.createdAt).getTime()
    - new Date(left.submittedAt || left.createdAt).getTime()
  )), [approvalSearch, products])
  const productDetailPurchases = productDetails?.purchases
    .map((purchase) => ({
      ...purchase,
      matchingItems: (purchase.items || []).filter((item) => (
        String(item.product?._id || item.product) === String(productDetails.product._id)
      )),
    }))
    .filter((purchase) => purchase.matchingItems.length) || []
  const displayedProducts = useMemo(() => products.filter((product) => {
    const query = productCatalogSearch.trim().toLowerCase()
    return !query || `${product.name} ${product.brand || ''} ${product.category || ''} ${product.department || ''} ${product.seller?.name || ''} ${product.seller?.email || ''}`
      .toLowerCase()
      .includes(query)
  }), [productCatalogSearch, products])
  const productsPerPage = 25
  const productPageCount = Math.max(1, Math.ceil(displayedProducts.length / productsPerPage))
  const currentProductPage = Math.min(productPage, productPageCount)
  const paginatedProducts = displayedProducts.slice(
    (currentProductPage - 1) * productsPerPage,
    currentProductPage * productsPerPage,
  )
  const approvalCount = categoryRequests.length
  const activeDepartment = departmentCatalog.find(({ slug }) => slug === form.department)
  const overviewRevenueMax = Math.max(0, ...(overviewSales?.days || []).map(({ revenue }) => revenue))
  const overviewSalesPoints = useMemo(() => {
    const days = overviewSales?.days || []
    const maximum = overviewRevenueMax || 1
    return days.map((day, index) => ({
      ...day,
      x: 34 + (index * 632) / Math.max(days.length - 1, 1),
      y: 190 - (day.revenue / maximum) * 142,
    }))
  }, [overviewRevenueMax, overviewSales])
  const activeOverviewSalesPoint = overviewSalesPoints.find(({ date }) => date === activeOverviewSalesDate)
  const activeOverviewSalesPosition = activeOverviewSalesPoint
    ? {
        left: `${Math.min(88, Math.max(12, (activeOverviewSalesPoint.x / 700) * 100))}%`,
        top: `${(activeOverviewSalesPoint.y / 252) * 100}%`,
      }
    : undefined
  const overviewSalesPath = overviewSalesPoints
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`)
    .join(' ')
  const overviewSalesArea = overviewSalesPoints.length
    ? `${overviewSalesPath} L ${overviewSalesPoints[overviewSalesPoints.length - 1].x} 208 L ${overviewSalesPoints[0].x} 208 Z`
    : ''
  const recentOrderStatuses = useMemo(() => {
    const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
    const colors = {
      pending: '#f5ad3d',
      confirmed: '#935bd0',
      processing: '#7d72df',
      shipped: '#31b7e8',
      delivered: '#42ca84',
      cancelled: '#ef4f88',
    }
    const counts = (overview?.recentOrders || []).reduce((result, order) => {
      result[order.status] = (result[order.status] || 0) + 1
      return result
    }, {})
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
    const circumference = 2 * Math.PI * 43
    let offset = 0
    return statuses.map((status) => {
      const count = counts[status] || 0
      const length = total ? (count / total) * circumference : 0
      const segment = { status, count, color: colors[status], length, offset }
      offset += length
      return segment
    })
  }, [overview?.recentOrders])

  const sectionTitle = useMemo(() => ({
    overview: 'Overview',
    products: 'Products',
    sellerRequests: 'Seller Requests',
    sales: 'Daily sales',
    productSales: 'Product sales',
    suppliers: 'Supplier purchases',
    orders: 'Orders',
    settlements: 'Seller settlements',
    customers: 'Customers & sellers',
    archived: 'Archived customers',
    complaints: 'Customer complaints',
    contact: 'Contact & payment details',
    coupons: 'Coupons',
    cookieConsent: 'Cookie consent',
  })[activeSection], [activeSection])

  useEffect(() => {
    if (activeSection !== 'contact') return undefined

    let active = true
    apiRequest('/settings/contact')
      .then(({ settings }) => {
        if (active) setContactForm({ ...emptyContactSettings, ...settings })
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setContactLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'settlements') return undefined

    let active = true
    apiRequest('/orders/admin/settlements', { auth: true })
      .then((items) => {
        if (active) setMarketplaceSettlements(items)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setSettlementLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'complaints') return undefined

    let active = true
    apiRequest('/admin/complaints', { auth: true })
      .then((items) => {
        if (active) setComplaints(items)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setComplaintLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'coupons') return undefined

    let active = true
    apiRequest('/coupons/admin', { auth: true })
      .then((couponData) => {
        if (active) setCoupons(couponData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setCouponLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'productSales') return undefined

    let active = true
    apiRequest('/sales/admin', { auth: true })
      .then((saleData) => {
        if (active) setProductSales(saleData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setSaleLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'cookieConsent') return undefined

    let active = true
    apiRequest('/cookie-consent/admin', { auth: true })
      .then((report) => {
        if (active) setCookieConsentReport(report)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setCookieConsentLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'suppliers') return undefined
    let active = true
    apiRequest('/admin/purchases', { auth: true })
      .then((purchaseData) => {
        if (active) setSupplierPurchases(purchaseData)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setPurchaseLoading(false)
      })
    return () => { active = false }
  }, [activeSection])

  useEffect(() => {
    if (activeSection !== 'sales') return undefined
    let active = true
    apiRequest(`/admin/sales/daily?from=${encodeURIComponent(salesFrom)}&to=${encodeURIComponent(salesTo)}`, { auth: true })
      .then((report) => {
        if (active) setDailySales(report)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setSalesLoading(false)
      })
    return () => { active = false }
  }, [activeSection, salesFrom, salesTo])

  useEffect(() => {
    if (activeSection !== 'overview') return undefined

    let active = true
    apiRequest(`/admin/sales/daily?from=${encodeURIComponent(salesFrom)}&to=${encodeURIComponent(salesTo)}`, { auth: true })
      .then((report) => {
        if (active) setOverviewSales(report)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setOverviewSalesLoading(false)
      })
    return () => { active = false }
  }, [activeSection, salesFrom, salesTo])

  const openEditor = useCallback((product = null) => {
    setEditor(product || {})
    const departmentSlug = product?.department
      || departmentCatalog.find((department) => department.subcategories.some(({ name }) => name === product?.category))?.slug
      || 'menswear'
    setForm(product ? {
      name: product.name,
      department: departmentSlug,
      category: product.category,
      brand: product.brand,
      description: product.description,
      seoTitle: product.seoTitle || '',
      seoDescription: product.seoDescription || '',
      tags: (product.tags || []).join('\n'),
      features: (product.features || []).join('\n'),
      uses: (product.uses || []).join('\n'),
      material: product.material || '',
      dimensions: product.dimensions || '',
      careInstructions: product.careInstructions || '',
      colors: (product.colors || []).map((color) => ({
        name: color.name,
        hex: color.hex,
        isAvailable: color.isAvailable !== false,
      })),
      sizes: (product.sizes || []).join('\n'),
      imageUrl: product.imageUrl,
      images: Array.isArray(product.images) ? [...product.images] : [],
      price: String(product.price),
      compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
      stock: String(product.stock),
      isFeatured: product.isFeatured,
      isHotSale: product.isHotSale || false,
      saleDiscountPercent: product.saleDiscountPercent ? String(product.saleDiscountPercent) : '',
      saleStartsAt: localDateTimeValue(
        product.saleStartsAt && Date.parse(product.saleEndsAt || '') > Date.now()
          ? new Date(product.saleStartsAt)
          : new Date(),
      ),
      saleEndsAt: localDateTimeValue(
        Date.parse(product.saleEndsAt || '') > Date.now()
          ? new Date(product.saleEndsAt)
          : new Date(Date.now() + 86400000),
      ),
      isActive: product.isActive,
    } : emptyProduct)
    setError('')
  }, [departmentCatalog])

  useEffect(() => {
    const handleAgentProductEdit = (event) => {
      const { productId, productName, stock } = event.detail || {}
      const product = products.find((item) => item._id === productId)
      if (!product) {
        setError(`The visible admin catalog does not contain ${productName || 'that product'} yet. Open the products section and try again.`)
        return
      }
      openEditor({
        ...product,
        ...(stock !== null && stock !== undefined ? { stock } : {}),
      })
      if (stock !== null && stock !== undefined) {
        setForm((current) => ({ ...current, stock: String(stock) }))
      }
    }
    window.addEventListener('alpha-matx-admin-product-edit', handleAgentProductEdit)
    return () => window.removeEventListener('alpha-matx-admin-product-edit', handleAgentProductEdit)
  }, [openEditor, products])

  const saveProduct = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    const editing = Boolean(editor?._id)
    try {
      const data = await apiRequest(editing ? `/products/admin/${editor._id}` : '/products/admin', {
        method: editing ? 'PATCH' : 'POST',
        auth: true,
        body: {
          ...form,
          price: Number(form.price),
          compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : 0,
          stock: Number(form.stock),
          images: form.images,
          saleDiscountPercent: form.isHotSale ? Number(form.saleDiscountPercent) : 0,
          saleStartsAt: form.isHotSale ? new Date(form.saleStartsAt).toISOString() : '',
          saleEndsAt: form.isHotSale ? new Date(form.saleEndsAt).toISOString() : '',
        },
      })
      setEditor(null)
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const openUserEditor = (customer) => {
    setUserEditor(customer)
    setUserForm({ name: customer.name, username: customer.username || '', email: customer.email, password: '' })
    setError('')
  }

  const saveUser = async (event) => {
    event.preventDefault()
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/auth/admin/users/${userEditor._id}`, {
        method: 'PATCH',
        auth: true,
        body: {
          ...userForm,
          ...(userForm.username.trim() ? { username: userForm.username.trim() } : { username: undefined }),
        },
      })
      setUserEditor(null)
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const showCustomerDetails = async (customer) => {
    setCustomerDetails({ user: customer, activity: [], orders: [], loading: true })
    try {
      const details = await apiRequest(`/auth/admin/users/${customer._id}/activity`, { auth: true })
      setCustomerDetails({ ...details, loading: false })
    } catch (requestError) {
      setCustomerDetails(null)
      setError(requestError.message)
    }
  }

  const updatePurchaseItem = (index, key, value) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index
        ? {
          ...item,
          [key]: value,
          ...(key === 'productSearch' ? { productId: '', productSearchOpen: true } : {}),
        }
        : item),
    }))
  }

  const selectPurchaseProduct = (index, product) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index
        ? { ...item, productId: product._id, productSearch: product.name, productSearchOpen: false }
        : item),
    }))
  }

  const setPurchaseProductSearchOpen = (index, isOpen) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, productSearchOpen: isOpen } : item
      )),
    }))
  }

  const saveSupplierPurchase = async (event) => {
    event.preventDefault()
    if (purchaseForm.items.some((item) => !item.productId)) {
      setNotice('')
      setError('Choose a product from the search results for every purchase item.')
      return
    }
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest('/admin/purchases', {
        method: 'POST',
        auth: true,
        body: {
          ...purchaseForm,
          purchasedAt: new Date(purchaseForm.purchasedAt).toISOString(),
          amountPaid: Number(purchaseForm.amountPaid),
          items: purchaseForm.items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            unitCost: Number(item.unitCost),
          })),
        },
      })
      setNotice(data.message)
      setPurchaseForm(emptyPurchaseForm())
      const [purchaseData, productData] = await Promise.all([
        apiRequest('/admin/purchases', { auth: true }),
        apiRequest('/products/admin', { auth: true }),
      ])
      setSupplierPurchases(purchaseData)
      setProducts(productData)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const saveSupplierPayment = async (event) => {
    event.preventDefault()
    if (!paymentPurchase) return
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/admin/purchases/${paymentPurchase._id}/payments`, {
        method: 'POST',
        auth: true,
        body: { ...supplierPayment, amount: Number(supplierPayment.amount) },
      })
      setNotice(data.message)
      setPaymentPurchase(null)
      setSupplierPayment({ amount: '', method: 'cash', reference: '' })
      setSupplierPurchases(await apiRequest('/admin/purchases', { auth: true }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const toggleUserActive = async (customer) => {
    const isActive = customer.isActive !== false
    if (isActive && !window.confirm(`Deactivate ${customer.name}? They will no longer be able to sign in or place orders.`)) return
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/auth/admin/users/${customer._id}`, {
        method: 'PATCH',
        auth: true,
        body: { isActive: !isActive },
      })
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const openUserDelete = (customer, isArchived = false) => {
    setDeletingUser(customer)
    setDeleteMode(isArchived ? 'permanent' : 'archive')
    setDeleteConfirmation('')
    setError('')
  }

  const deleteUser = async (event) => {
    event.preventDefault()
    if (deleteConfirmation.trim().toLowerCase() !== deletingUser.email.toLowerCase()) {
      setError('Enter the user email exactly to confirm this action.')
      return
    }

    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/auth/admin/users/${deletingUser._id}`, {
        method: 'DELETE',
        auth: true,
        body: { mode: deleteMode },
      })
      setDeletingUser(null)
      setDeleteConfirmation('')
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const restoreUser = async (customer) => {
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/auth/admin/users/${customer._id}`, {
        method: 'PATCH',
        auth: true,
        body: { isActive: true },
      })
      setNotice(`${data.message} ${customer.name} is back in customer accounts.`)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const saveContactSettings = async (event) => {
    event.preventDefault()
    setContactSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest('/settings/contact', {
        method: 'PUT',
        auth: true,
        body: contactForm,
      })
      setContactForm(data.settings)
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setContactSaving(false)
    }
  }

  const testEmailDelivery = async () => {
    setEmailTesting(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest('/admin/email/test', { method: 'POST', auth: true })
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setEmailTesting(false)
    }
  }

  const saveCoupon = async (event) => {
    event.preventDefault()
    setCouponSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest('/coupons/admin', {
        method: 'POST',
        auth: true,
        body: {
          ...couponForm,
          code: couponForm.code.trim().toUpperCase(),
          discountPercent: Number(couponForm.discountPercent),
          expiresAt: couponForm.expiresAt ? new Date(couponForm.expiresAt).toISOString() : '',
          productIds: couponForm.productIds,
        },
      })
      setCoupons((current) => [{
        ...data.coupon,
        usageCount: 0,
        uniqueCustomerCount: 0,
        reliefByCurrency: { PKR: 0 },
      }, ...current])
      setCouponForm(emptyCoupon)
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCouponSaving(false)
    }
  }

  const selectSaleProduct = (product) => {
    setSaleForm((current) => ({
      ...current,
      productId: product._id,
      productSearch: product.name,
      productSearchOpen: false,
    }))
  }

  const saveProductSale = async (event) => {
    event.preventDefault()
    setSaleSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest('/sales/admin', {
        method: 'POST',
        auth: true,
        body: {
          productId: saleForm.productId,
          discountPercent: Number(saleForm.discountPercent),
          startsAt: pakistanDateTimeToIso(saleForm.startsAt),
          endsAt: pakistanDateTimeToIso(saleForm.endsAt),
        },
      })
      setProductSales((current) => [data.sale, ...current])
      setProducts((current) => current.map((product) => (
        product._id === data.sale.productId
          ? {
            ...product,
            isHotSale: true,
            saleDiscountPercent: data.sale.discountPercent,
            saleStartsAt: data.sale.startsAt,
            saleEndsAt: data.sale.endsAt,
          }
          : product
      )))
      setSaleForm(createEmptySaleForm())
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaleSaving(false)
    }
  }

  const endProductSale = async (sale) => {
    const status = getSaleStatus(sale, saleNow)
    const action = status === 'scheduled' ? 'cancel the scheduled sale for' : 'end the sale for'
    if (!window.confirm(`Are you sure you want to ${action} "${sale.productName}"?`)) return

    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/sales/admin/${sale.productId}/${sale._id}/cancel`, {
        method: 'PATCH',
        auth: true,
      })
      setProductSales((current) => current.map((item) => (
        item.productId === sale.productId && item._id === sale._id ? data.sale : item
      )))
      setProducts((current) => current.map((product) => (
        product._id === sale.productId ? { ...product, ...data.productSale } : product
      )))
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const toggleCoupon = async (coupon) => {
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/coupons/admin/${coupon._id}`, {
        method: 'PATCH',
        auth: true,
        body: { isActive: !coupon.isActive },
      })
      setCoupons((current) => current.map((item) => item._id === coupon._id ? { ...item, ...data.coupon } : item))
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const removeCoupon = async (coupon) => {
    if (!window.confirm(`Delete coupon ${coupon.code}?`)) return
    setIsWorking(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/coupons/admin/${coupon._id}`, {
        method: 'DELETE',
        auth: true,
      })
      setCoupons((current) => current.filter((item) => item._id !== coupon._id))
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const archiveProduct = async (product) => {
    if (!window.confirm(`Remove "${product.name}" from the storefront? Past orders will be kept.`)) return
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/products/admin/${product._id}`, { method: 'DELETE', auth: true })
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const changeOrderStatus = async (order, status) => {
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/orders/admin/${order._id}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status },
      })
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const changeComplaintStatus = async (complaint, status) => {
    setComplaintWorkingId(complaint._id)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/admin/complaints/${complaint._id}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status },
      })
      setComplaints((current) => current.map((item) => item._id === complaint._id ? data.complaint : item))
      setNotice(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setComplaintWorkingId('')
    }
  }

  const replyToComplaint = async (event, complaint) => {
    event.preventDefault()
    const message = (complaintReplies[complaint._id] || '').trim()
    if (!message) return
    setComplaintWorkingId(complaint._id)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(`/admin/complaints/${complaint._id}/replies`, {
        method: 'POST',
        auth: true,
        body: { message },
      })
      setComplaints((current) => current.map((item) => item._id === complaint._id ? data.complaint : item))
      if (data.replyEmailSent) {
        setComplaintReplies((current) => ({ ...current, [complaint._id]: '' }))
        setNotice(data.message)
      } else {
        setError(data.message)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setComplaintWorkingId('')
    }
  }

  const changeOrderPaymentStatus = async (order, paymentStatus) => {
    setError('')
    setNotice('')
    setIsWorking(true)
    try {
      const data = await apiRequest(`/orders/admin/${order._id}/payment-status`, {
        method: 'PATCH',
        auth: true,
        body: { paymentStatus },
      })
      setNotice(data.message)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsWorking(false)
    }
  }

  const openSettlementEditor = (settlement) => {
    setSettlementEditor(settlement)
    setSettlementForm({ paymentMethod: 'bank_transfer', paymentReference: '', notes: '' })
    setError('')
  }

  const recordMarketplaceSettlement = async (event) => {
    event.preventDefault()
    if (!settlementEditor) return
    setSettlementSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await apiRequest(
        `/orders/admin/${settlementEditor.orderId}/settlements/${settlementEditor.sellerId}`,
        { method: 'PATCH', auth: true, body: settlementForm },
      )
      setNotice(data.message)
      setSettlementEditor(null)
      setSettlementLoading(true)
      const items = await apiRequest('/orders/admin/settlements', { auth: true })
      setMarketplaceSettlements(items)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSettlementLoading(false)
      setSettlementSaving(false)
    }
  }

  const switchSection = (section) => {
    setMobileNavOpen(false)
    if (!adminNavigation.some(({ key }) => key === section)) return
    if (section !== activeSection || searchParams.get('section') !== section) {
      navigate(`/admin?section=${encodeURIComponent(section)}`, { replace: true })
    }
    if (section === activeSection) return
    setContactLoading(section === 'contact')
    setCouponLoading(section === 'coupons')
    setSalesLoading(section === 'sales')
    setSaleLoading(section === 'productSales')
    setCookieConsentLoading(section === 'cookieConsent')
    setPurchaseLoading(section === 'suppliers')
    setComplaintLoading(section === 'complaints')
    setSettlementLoading(section === 'settlements')
    setNotice('')
    setError('')
    setIsSectionLoading(true)
    if (sectionTimer.current) window.clearTimeout(sectionTimer.current)
    sectionTimer.current = window.setTimeout(() => setIsSectionLoading(false), 350)
  }

  useEffect(() => {
    const onCouponCreated = () => {
      apiRequest('/coupons/admin', { auth: true })
        .then(setCoupons)
        .catch((requestError) => setError(requestError.message))
    }
    window.addEventListener('alpha-matx-coupon-created', onCouponCreated)
    return () => {
      window.removeEventListener('alpha-matx-coupon-created', onCouponCreated)
    }
  }, [navigate])

  const signOut = () => {
    setSignOutActive(true)
    window.setTimeout(() => {
      logout()
      navigate('/')
    }, 3000)
  }

  return (
    <div className="admin-shell">
      <AuthTransition mode="signout" active={signOutActive} />
      {(submitting || isWorking || isSectionLoading || contactSaving || couponSaving || saleSaving) && (
        <AppLoader label={isWorking ? 'Updating your store' : isSectionLoading ? 'Opening this section' : contactSaving ? 'Saving contact details' : couponSaving ? 'Saving coupon' : saleSaving ? 'Saving product sale' : editor?._id ? 'Saving product changes' : 'Adding your product'} />
      )}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-heading">
          <Link className="admin-brand" to="/"><BrandLogo compact className="admin-brand-logo" /><strong>DHAAGA <i>ADMIN</i></strong></Link>
          <button
            type="button"
            className="admin-mobile-nav-toggle"
            aria-label={mobileNavOpen ? 'Close admin sections' : 'Open admin sections'}
            aria-expanded={mobileNavOpen}
            aria-controls="admin-section-navigation"
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? <X size={17} /> : <Menu size={17} />}
            <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>
        <p className="admin-nav-label">WORKSPACE</p>
        <nav id="admin-section-navigation" className={`admin-nav${mobileNavOpen ? ' is-mobile-open' : ''}`} aria-label="Admin sections">
          {adminNavigation.map(({ key, label, icon: Icon }) => (
            <button type="button" className={`admin-nav-item${activeSection === key ? ' active' : ''}${key === 'complaints' ? ' complaints-nav-item' : ''}`} key={key} onClick={() => switchSection(key)}>
              <Icon size={18} /><span>{label}</span>
              {key === 'orders' && overview?.stats?.orders > 0 && <small>{overview.stats.orders}</small>}
              {key === 'products' && lowStockProducts.length > 0 && <small className="low-stock-count">{lowStockProducts.length}</small>}
              {key === 'products' && approvalCount > 0 && <small className="approval-count">{approvalCount}</small>}
              {key === 'sellerRequests' && pendingProductCount > 0 && <small className="approval-count">{pendingProductCount}</small>}
              {key === 'archived' && archivedUsers.length > 0 && <small>{archivedUsers.length}</small>}
              {key === 'complaints' && pendingComplaintCount > 0 && <small>{pendingComplaintCount}</small>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <div className="admin-user-chip"><span className="admin-user-avatar">{user?.avatarUrl ? <img src={resolveMediaUrl(user.avatarUrl)} alt="" /> : user?.name?.slice(0, 1).toUpperCase() || 'A'}</span><div><strong>{user?.name}</strong><small>Administrator</small></div></div>
          <button type="button" onClick={signOut} className="admin-signout"><LogOut size={17} /> Sign out</button>
          <Link className="back-to-store" to="/"><ArrowLeft size={16} /> Back to storefront</Link>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar"><div><p className="eyebrow">Dhaaga Studio / Workspace</p><h1>{sectionTitle}</h1></div><Link to="/" className="secondary-button"><ArrowLeft size={15} /> View storefront</Link></header>
        <div className="admin-content">
          {error && !editor && !userEditor && !deletingUser && !paymentPurchase && <FeedbackMessage message={error} onDismiss={() => setError('')} className="admin-alert error" />}
          {notice && <FeedbackMessage message={notice} onDismiss={() => setNotice('')} variant="success" className="admin-alert success" />}
          {loading && !overview && <div className="admin-loading"><AppLoader label="Loading your store dashboard" /></div>}

          {!loading && activeSection === 'overview' && overview && (
            <>
              {lowStockProducts.length > 0 && (
                <section className="low-stock-alert" aria-live="polite">
                  <div className="low-stock-heading">
                    <span className="low-stock-icon"><AlertTriangle size={18} /></span>
                    <div><p className="eyebrow">Inventory notice</p><h2>{lowStockProducts.length} product{lowStockProducts.length === 1 ? '' : 's'} need restocking</h2></div>
                    <span className="low-stock-threshold">Alert at {LOW_STOCK_THRESHOLD} or fewer</span>
                  </div>
                  <div className="low-stock-list">
                    {lowStockProducts.slice(0, 8).map((product) => (
                      <div className="low-stock-row" key={product._id}>
                        <div><strong>{product.name}</strong><small>ID: {product._id} · {product.stock} left — please arrange replenishment.</small></div>
                        <button className="small-action danger" type="button" onClick={() => openEditor(product)}>Update stock</button>
                      </div>
                    ))}
                    {lowStockProducts.length > 8 && (
                      <button className="secondary-button compact-button" type="button" onClick={() => switchSection('products')}>
                        View all {lowStockProducts.length} products
                      </button>
                    )}
                  </div>
                </section>
              )}
              <div className="stats-grid dashboard-metrics">
                {[
                  { label: 'PKR order revenue', value: formatPrice(overview.stats.revenue), icon: ShoppingBag },
                  { label: 'Orders placed', value: overview.stats.orders, icon: ClipboardList },
                  { label: 'Active products', value: overview.stats.products, icon: Package },
                  { label: 'Registered customers', value: overview.stats.users, icon: Users },
                ].map(({ label, value, icon: Icon }, index) => <article className={`stat-card dashboard-metric-card dashboard-metric-${index + 1}`} key={label}><span className="stat-icon"><Icon size={19} /></span><span className="stat-label">{label}</span><strong>{value}</strong></article>)}
              </div>
              <div className="admin-analytics-grid">
                <section className="admin-panel dashboard-chart-card">
                  <div className="dashboard-section-heading"><div><p className="eyebrow">Store performance</p><h2>Revenue analytics</h2></div><span className="dashboard-period-pill">{overviewSales ? `${new Date(`${overviewSales.from}T12:00:00`).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })} – ${new Date(`${overviewSales.to}T12:00:00`).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })}` : 'Last 7 days'}</span></div>
                  {overviewSalesLoading ? (
                    <div className="admin-analytics-loading"><AppLoader label="Loading sales analytics" /></div>
                  ) : overviewSales && overviewSales.days.length > 0 ? (
                    <>
                      <div className="dashboard-chart-summary"><strong>{formatPrice(overviewSales.totalRevenue, overviewSales.currency)}</strong><span>Daily paid and delivered orders · PKR</span></div>
                      <div className="dashboard-chart-stage">
                        <svg className="dashboard-revenue-svg" viewBox="0 0 700 252" role="img" aria-label="Daily revenue for the last seven days">
                          <defs>
                            <linearGradient id="dashboard-revenue-fill" x1="0" x2="0" y1="0" y2="1">
                              <stop offset="0%" stopColor="#b88e2f" stopOpacity=".28" />
                              <stop offset="100%" stopColor="#b88e2f" stopOpacity=".015" />
                            </linearGradient>
                            <linearGradient id="dashboard-revenue-line" x1="0" x2="1" y1="0" y2="0">
                              <stop offset="0%" stopColor="#c49a42" />
                              <stop offset="100%" stopColor="#8f6d25" />
                            </linearGradient>
                          </defs>
                          {[54, 96, 138, 180, 208].map((y) => <line className="dashboard-chart-gridline" key={y} x1="24" x2="676" y1={y} y2={y} />)}
                          {overviewSalesArea && <path className="dashboard-chart-area" d={overviewSalesArea} fill="url(#dashboard-revenue-fill)" />}
                          {overviewSalesPath && <path className="dashboard-chart-line" d={overviewSalesPath} stroke="url(#dashboard-revenue-line)" />}
                          {overviewSalesPoints.map(({ date, x, y, revenue, orders }, index) => (
                            <g
                              className="dashboard-chart-point"
                              key={date}
                              style={{ '--point-delay': `${index * 90}ms` }}
                              role="img"
                              tabIndex={0}
                              aria-label={`${new Date(`${date}T12:00:00`).toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long' })}: ${formatPrice(revenue, overviewSales.currency)}, ${orders} orders`}
                              aria-describedby={activeOverviewSalesDate === date ? 'dashboard-revenue-tooltip' : undefined}
                              onPointerEnter={() => setActiveOverviewSalesDate(date)}
                              onPointerLeave={() => setActiveOverviewSalesDate('')}
                              onFocus={() => setActiveOverviewSalesDate(date)}
                              onBlur={() => setActiveOverviewSalesDate('')}
                            >
                              <circle className="dashboard-chart-point-halo" cx={x} cy={y} r="8" />
                              <circle className="dashboard-chart-point-dot" cx={x} cy={y} r="3.5" />
                              <text className="dashboard-chart-date" x={x} y="238" textAnchor="middle">{new Date(`${date}T12:00:00`).toLocaleDateString('en-PK', { weekday: 'short' })}</text>
                            </g>
                          ))}
                        </svg>
                        {activeOverviewSalesPoint && (
                          <div
                            id="dashboard-revenue-tooltip"
                            className="dashboard-revenue-tooltip"
                            role="tooltip"
                            style={activeOverviewSalesPosition}
                          >
                            <strong>{formatPrice(activeOverviewSalesPoint.revenue, overviewSales.currency)}</strong>
                            <span>{new Date(`${activeOverviewSalesPoint.date}T12:00:00`).toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
                            <span>{activeOverviewSalesPoint.orders} order{activeOverviewSalesPoint.orders === 1 ? '' : 's'}</span>
                          </div>
                        )}
                      </div>
                      {overviewSales.totalRevenue === 0 && <p className="admin-analytics-empty">No paid sales in this date range yet.</p>}
                    </>
                  ) : (
                    <p className="admin-analytics-empty">Sales data is not available for this date range.</p>
                  )}
                </section>
                <section className="admin-panel dashboard-status-card">
                  <div className="dashboard-section-heading"><div><p className="eyebrow">Order activity</p><h2>Recent order mix</h2></div></div>
                  <p className="dashboard-status-caption">Status breakdown of the latest {overview.recentOrders.length} orders</p>
                  <div className="dashboard-donut-layout">
                    <div className="dashboard-donut-wrap">
                      <svg className="dashboard-donut" viewBox="0 0 120 120" role="img" aria-label={`Order statuses for ${overview.recentOrders.length} recent orders`}>
                        <circle className="dashboard-donut-track" cx="60" cy="60" r="43" />
                        {recentOrderStatuses.filter(({ count }) => count > 0).map(({ status, color, length, offset }) => (
                          <circle
                            className="dashboard-donut-segment"
                            key={status}
                            cx="60"
                            cy="60"
                            r="43"
                            stroke={color}
                            strokeDasharray={`${length} ${2 * Math.PI * 43 - length}`}
                            strokeDashoffset={-offset}
                          />
                        ))}
                      </svg>
                      <div className="dashboard-donut-total"><strong>{overview.recentOrders.length}</strong><span>orders</span></div>
                    </div>
                    <ul className="dashboard-status-legend">
                      {recentOrderStatuses.filter(({ count }) => count > 0).map(({ status, count, color }) => (
                        <li key={status}><span className="dashboard-status-dot" style={{ backgroundColor: color }} /><span>{status[0].toUpperCase() + status.slice(1)}</span><strong>{count}</strong></li>
                      ))}
                    </ul>
                  </div>
                  {overview.recentOrders.length === 0 && <p className="admin-analytics-empty">New order activity will appear here.</p>}
                </section>
              </div>
              <div className="admin-panels dashboard-lower-panels">
                <section className="admin-panel">
                  <div className="panel-heading"><div><span className="eyebrow">Latest activity</span><h2>Recent customers</h2></div><button className="text-button dashboard-view-all" type="button" onClick={() => switchSection('customers')}><span>All customers</span><ArrowUpRight size={14} /></button></div>
                  {overview.recentUsers.length === 0 ? <p className="table-empty">No customers have registered yet.</p> : overview.recentUsers.map((customer) => <div className="mini-row" key={customer._id}><span className="avatar">{customer.name.slice(0, 1).toUpperCase()}</span><div className="mini-row-main"><strong>{customer.name}</strong><small>{customer.email}</small></div><span className="mini-date">{formatDate(customer.lastLoginAt)}</span></div>)}
                </section>
                <section className="admin-panel">
                  <div className="panel-heading"><div><span className="eyebrow">Store activity</span><h2>Recent orders</h2></div><button className="text-button dashboard-view-all" type="button" onClick={() => switchSection('orders')}><span>All orders</span><ArrowUpRight size={14} /></button></div>
                  {overview.recentOrders.length === 0 ? <p className="table-empty">Your first order will appear here.</p> : (
                    <div className="dashboard-order-table-wrap">
                      <table className="dashboard-order-table">
                        <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
                        <tbody>{overview.recentOrders.slice(0, 5).map((order) => (
                          <tr key={order._id}>
                            <td>{order.orderNumber}</td>
                            <td>{order.user?.name || 'Customer'}</td>
                            <td>{formatPrice(order.total, order.currency || 'PKR')}</td>
                            <td><span className={`dashboard-order-status status-${order.status}`}>{order.status}</span></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {!loading && activeSection === 'products' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Your catalog</span><h2>Manage products</h2></div><button className="primary-button compact-button" type="button" disabled={departmentCatalogLoading || !departmentCatalog.length} onClick={() => openEditor()}><Plus size={16} /> Add product</button></div>
              {categoryRequests.length > 0 && (
                <section className="category-review-queue" aria-label="Pending seller category approvals">
                  <div className="panel-heading"><div><span className="eyebrow">Seller requests</span><h3>Category approvals</h3></div><span className="panel-count">{categoryRequests.length} pending</span></div>
                  {categoryRequests.map((request) => (
                    <article className="category-review-item" key={request._id}>
                      <div>
                        <strong>{request.departmentName} / {request.subcategoryName}</strong>
                        <small>{request.seller?.name || 'Seller'} · {request.seller?.email || 'No email'} · {formatDate(request.createdAt)}</small>
                      </div>
                      <div className="table-actions">
                        <button type="button" className="small-action" disabled={isWorking} onClick={() => reviewCategoryRequest(request, 'approved')}>Approve</button>
                        <button type="button" className="small-action danger" disabled={isWorking} onClick={() => reviewCategoryRequest(request, 'rejected')}>Reject</button>
                      </div>
                    </article>
                  ))}
                </section>
              )}
              <label className="admin-product-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search products"
                  value={productCatalogSearch}
                  onChange={(event) => {
                    setProductCatalogSearch(event.target.value)
                    setProductPage(1)
                  }}
                  placeholder="Search products, categories, or sellers..."
                />
              </label>
              <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Department / subcategory</th><th>Seller</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>
                {paginatedProducts.map((product) => <tr className="admin-product-row" key={product._id}>
                  <td><div className="admin-product-cell"><img src={resolveMediaUrl(product.imageUrl)} alt="" /><span><strong>{product.name}</strong><small>{product.brand}</small></span></div></td>
                  <td>{departmentCatalog.find(({ slug }) => slug === product.department)?.name || product.department}<small className="table-subline">{product.category}</small></td>
                  <td>{product.seller?.name || 'Dhaaga Studio'}<small className="table-subline">{product.seller ? `Code ${product.seller.accountCode || 3} · ${product.seller.email}` : 'Store-owned listing'}</small></td>
                  <td>{formatPrice(product.price)}{product.isHotSale && <small className="sale-admin-note">{Date.parse(product.saleStartsAt || '') > saleNow ? `Scheduled · ${product.saleDiscountPercent}% off` : Date.parse(product.saleEndsAt || '') > saleNow ? `Hot Sale · ${product.saleDiscountPercent}% off · ${formatPrice(product.price * (100 - product.saleDiscountPercent) / 100)}` : 'Hot Sale ended'}</small>}</td><td><span className={product.isActive && product.stock <= LOW_STOCK_THRESHOLD ? 'stock-quantity low' : 'stock-quantity'}>{product.stock}</span>{product.isActive && product.stock <= LOW_STOCK_THRESHOLD && <small className="stock-warning-label">Restock soon</small>}</td>
                  <td>
                    <span className={product.approvalStatus === 'pending' ? 'status-pill status-pending' : product.approvalStatus === 'rejected' ? 'status-pill status-cancelled' : product.isActive ? 'status-pill status-delivered' : 'status-pill status-cancelled'}>
                      {product.approvalStatus === 'pending' ? 'Awaiting approval' : product.approvalStatus === 'rejected' ? 'Rejected' : product.isActive ? 'Live' : 'Hidden'}
                    </span>
                    {product.approvalNote && <small className="table-subline">{product.approvalNote}</small>}
                  </td>
                  <td><div className="table-actions product-row-actions">
                    <button type="button" className="small-action" disabled={departmentCatalogLoading || !departmentCatalog.length} onClick={() => openEditor(product)}><Pencil size={13} aria-hidden="true" /><span>Edit</span></button>{product.isActive && <button type="button" className="small-action danger" onClick={() => archiveProduct(product)}><Archive size={14} aria-hidden="true" /><span>Hide</span></button>}
                  </div></td>
                </tr>)}
                {displayedProducts.length === 0 && <tr><td className="table-empty" colSpan="7">{products.length ? 'No products match your search.' : 'No products in your catalog yet.'}</td></tr>}
              </tbody></table></div>
              {displayedProducts.length > productsPerPage && (
                <nav className="admin-product-pagination" aria-label="Product pages">
                  <span aria-live="polite">
                    Showing {(currentProductPage - 1) * productsPerPage + 1}–{Math.min(currentProductPage * productsPerPage, displayedProducts.length)} of {displayedProducts.length}
                  </span>
                  <div>
                    <button type="button" className="small-action" disabled={currentProductPage === 1} onClick={() => setProductPage(currentProductPage - 1)}>Previous</button>
                    <span>Page {currentProductPage} of {productPageCount}</span>
                    <button type="button" className="small-action" disabled={currentProductPage === productPageCount} onClick={() => setProductPage(currentProductPage + 1)}>Next</button>
                  </div>
                </nav>
              )}
            </section>
          )}

          {rejectionEditor && (
            <div className="modal-backdrop" onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isWorking) {
                setRejectionEditor(null)
                setRejectionReason('')
                setError('')
              }
            }}>
              <section className="user-editor" role="dialog" aria-modal="true" aria-labelledby="seller-rejection-title">
                <div className="editor-heading">
                  <div><p className="eyebrow">Seller product review</p><h2 id="seller-rejection-title">Reject {rejectionEditor.name}?</h2></div>
                  <button type="button" className="icon-button" disabled={isWorking} aria-label="Close rejection form" onClick={() => setRejectionEditor(null)}><X size={20} /></button>
                </div>
                <p className="delete-user-copy">Give the seller a clear reason so they can correct and resubmit the listing.</p>
                <form className="editor-form" onSubmit={confirmProductRejection}>
                  <label className="editor-wide">Rejection reason<textarea required minLength={5} maxLength={500} rows={4} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} /></label>
                  {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
                  <div className="editor-actions editor-wide">
                    <button type="button" className="secondary-button" disabled={isWorking} onClick={() => { setRejectionEditor(null); setError('') }}>Cancel</button>
                    <button type="submit" className="primary-button destructive-button" disabled={isWorking || rejectionReason.trim().length < 5}>Confirm rejection</button>
                  </div>
                </form>
              </section>
            </div>
          )}

          {!loading && activeSection === 'sellerRequests' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">Marketplace review</span><h2>Seller product requests</h2></div>
                <span className="panel-count">{pendingProductCount} pending</span>
              </div>
              <label className="product-review-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search pending product approvals"
                  value={approvalSearch}
                  onChange={(event) => setApprovalSearch(event.target.value)}
                  placeholder="Search products or sellers..."
                />
              </label>
              {pendingProductCount === 0 ? <p className="table-empty">There are no pending seller product requests.</p> : pendingSellerProducts.length ? pendingSellerProducts.map((product) => (
                <article className="product-review-item" key={product._id}>
                  <img src={resolveMediaUrl(product.imageUrl)} alt="" />
                  <div className="product-review-copy">
                    <strong>{product.name}</strong>
                    <span>{product.category} · {formatPrice(product.price)} · Stock {product.stock}</span>
                    <small>{product.seller?.name || 'Seller'} · {product.seller?.email || 'No email'} · Submitted {formatComplaintDate(product.submittedAt || product.createdAt)}</small>
                  </div>
                  <div className="table-actions">
                    <button type="button" className="small-action" onClick={() => openProductDetails(product)}><Eye size={13} aria-hidden="true" /><span>Details</span></button>
                    <button type="button" className="small-action" disabled={isWorking} onClick={() => reviewProduct(product, 'approved')}>Approve &amp; publish</button>
                    <button type="button" className="small-action danger" disabled={isWorking} onClick={() => reviewProduct(product, 'rejected')}>Reject</button>
                  </div>
                </article>
              )) : <p className="table-empty">No pending products match that search.</p>}
            </section>
          )}

          {!loading && activeSection === 'sales' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Revenue tracking · PKR</span><h2>Daily sales performance</h2></div></div>
              <div className="sales-date-filter">
                <label>From<input type="date" value={salesFrom} max={salesTo} onChange={(event) => { setSalesLoading(true); setSalesFrom(event.target.value) }} /></label>
                <label>To<input type="date" value={salesTo} min={salesFrom} max={pakistanDateValue()} onChange={(event) => { setSalesLoading(true); setSalesTo(event.target.value) }} /></label>
                <span>Paid orders and delivered cash-on-delivery orders are included.</span>
              </div>
              {salesLoading ? <div className="contact-settings-loading"><AppLoader label="Calculating daily sales" /></div> : dailySales && (
                <>
                  <div className="sales-summary">
                    <article><span><CircleDollarSign size={17} /> Revenue in range</span><strong>{formatPrice(dailySales.totalRevenue, dailySales.currency)}</strong></article>
                    <article><span><ShoppingBag size={17} /> Orders counted</span><strong>{dailySales.totalOrders}</strong></article>
                  </div>
                  <div className="admin-table-wrap"><table className="admin-table sales-daily-table"><thead><tr><th>Date</th><th>Revenue</th><th>Orders</th></tr></thead><tbody>
                    {dailySales.days.map((day) => <tr key={day.date}><td>{new Date(`${day.date}T12:00:00`).toLocaleDateString()}</td><td>{formatPrice(day.revenue, dailySales.currency)}</td><td>{day.orders}</td></tr>)}
                  </tbody></table></div>
                  <p className="contact-form-note sales-report-basis">{dailySales.basis} Reporting dates use Pakistan Standard Time.</p>
                </>
              )}
            </section>
          )}

          {!loading && activeSection === 'suppliers' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Purchases & payables</span><h2>Supplier purchase ledger</h2></div><span className="panel-count">{supplierPurchases.length} purchases</span></div>
              <form className="supplier-purchase-form" onSubmit={saveSupplierPurchase}>
                <label>Supplier / company<input required maxLength={120} value={purchaseForm.supplierName} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierName: event.target.value })} /></label>
                <label>Phone<input type="tel" maxLength={30} value={purchaseForm.supplierPhone} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierPhone: event.target.value })} /></label>
                <label>Email<input type="email" maxLength={254} value={purchaseForm.supplierEmail} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierEmail: event.target.value })} /></label>
                <label>Invoice number<input maxLength={80} value={purchaseForm.invoiceNumber} onChange={(event) => setPurchaseForm({ ...purchaseForm, invoiceNumber: event.target.value })} /></label>
                <label>Purchase date<input type="datetime-local" required value={purchaseForm.purchasedAt} onChange={(event) => setPurchaseForm({ ...purchaseForm, purchasedAt: event.target.value })} /></label>
                <fieldset className="supplier-items-field editor-wide">
                  <legend>Products purchased</legend>
                  {purchaseForm.items.map((item, index) => {
                    const selectedProduct = activeSupplierProducts.find((product) => product._id === item.productId)
                    const query = (item.productSearch || '').trim().toLowerCase()
                    const matchingProducts = query
                      ? activeSupplierProducts.filter((product) => (
                        `${product.name} ${product.brand || ''} ${product.category || ''} ${product.department || ''}`
                          .toLowerCase()
                          .includes(query)
                      )).slice(0, 8)
                      : []
                    const resultsId = `supplier-product-results-${index}`

                    return (
                      <div className="supplier-item-row" key={`supplier-item-${index}`}>
                        <div className="supplier-product-field">
                          <label htmlFor={`supplier-product-search-${index}`}>Product</label>
                          <div
                            className="supplier-product-picker"
                            onBlur={(event) => {
                              if (!event.currentTarget.contains(event.relatedTarget)) {
                                setPurchaseProductSearchOpen(index, false)
                              }
                            }}
                          >
                            <Search size={15} aria-hidden="true" />
                            <input
                              id={`supplier-product-search-${index}`}
                              type="search"
                              required
                              autoComplete="off"
                              value={item.productSearch || selectedProduct?.name || ''}
                              placeholder="Search products..."
                              role="combobox"
                              aria-autocomplete="list"
                              aria-expanded={item.productSearchOpen}
                              aria-controls={item.productSearchOpen ? resultsId : undefined}
                              aria-required="true"
                              aria-invalid={!item.productId && Boolean(item.productSearch)}
                              onFocus={() => setPurchaseProductSearchOpen(index, true)}
                              onChange={(event) => updatePurchaseItem(index, 'productSearch', event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Escape') {
                                  setPurchaseProductSearchOpen(index, false)
                                } else if (event.key === 'Enter' && matchingProducts.length > 0) {
                                  event.preventDefault()
                                  selectPurchaseProduct(index, matchingProducts[0])
                                }
                              }}
                            />
                            {item.productSearchOpen && (
                              <div className="supplier-product-results" id={resultsId} role="listbox" aria-label="Matching products">
                                {!query ? (
                                  <p>Type a product name to search.</p>
                                ) : matchingProducts.length > 0 ? matchingProducts.map((product) => (
                                  <button
                                    type="button"
                                    role="option"
                                    aria-selected={product._id === item.productId}
                                    key={product._id}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => selectPurchaseProduct(index, product)}
                                  >
                                    <span>{product.name}</span>
                                    <small>{product.category || product.department || 'Store product'}</small>
                                  </button>
                                )) : <p>No matching products found.</p>}
                              </div>
                            )}
                          </div>
                          {!item.productId && item.productSearch && <small className="supplier-product-hint">Choose a product from the search results.</small>}
                        </div>
                        <label>Quantity<input type="number" min="1" max="100000" step="1" required value={item.quantity} onChange={(event) => updatePurchaseItem(index, 'quantity', event.target.value)} /></label>
                        <label>Unit cost (PKR)<input type="number" min="0" max="100000000" step="0.01" required value={item.unitCost} onChange={(event) => updatePurchaseItem(index, 'unitCost', event.target.value)} /></label>
                        {purchaseForm.items.length > 1 && <button className="small-action danger supplier-remove-item" type="button" onClick={() => setPurchaseForm({ ...purchaseForm, items: purchaseForm.items.filter((_, itemIndex) => itemIndex !== index) })} aria-label="Remove purchase item"><Trash2 size={14} /></button>}
                      </div>
                    )
                  })}
                  <button className="text-button supplier-add-item" type="button" onClick={() => setPurchaseForm({ ...purchaseForm, items: [...purchaseForm.items, { productId: '', quantity: '1', unitCost: '', productSearch: '', productSearchOpen: false }] })}><Plus size={14} /> Add another product</button>
                </fieldset>
                <label>Paid now (PKR)<input type="number" min="0" step="0.01" required value={purchaseForm.amountPaid} onChange={(event) => setPurchaseForm({ ...purchaseForm, amountPaid: event.target.value })} /></label>
                <label>Payment method<select value={purchaseForm.paymentMethod} onChange={(event) => setPurchaseForm({ ...purchaseForm, paymentMethod: event.target.value })}><option value="cash">Cash</option><option value="bank">Bank</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="other">Other</option></select></label>
                <label>Payment reference<input maxLength={100} value={purchaseForm.paymentReference} onChange={(event) => setPurchaseForm({ ...purchaseForm, paymentReference: event.target.value })} /></label>
                <label className="editor-wide">Notes<textarea rows="2" maxLength={1000} value={purchaseForm.notes} onChange={(event) => setPurchaseForm({ ...purchaseForm, notes: event.target.value })} /></label>
                <button className="primary-button supplier-submit editor-wide" type="submit" disabled={isWorking || !products.some((product) => product.isActive)}><Plus size={15} /> Record purchase & update stock</button>
              </form>
              <p className="contact-form-note supplier-ledger-note">Recording a purchase adds the received quantities to inventory and tracks the supplier total, payments, and outstanding balance.</p>
              {purchaseLoading ? <div className="contact-settings-loading"><AppLoader label="Loading supplier ledger" /></div> : (
                <div className="admin-table-wrap"><table className="admin-table supplier-ledger-table"><thead><tr><th>Supplier / date</th><th>Purchased items</th><th>Total</th><th>Paid</th><th>Balance due</th><th>Payment history</th><th>Action</th></tr></thead><tbody>
                  {supplierPurchases.map((purchase) => <tr key={purchase._id}>
                    <td><strong>{purchase.supplierName}</strong><small className="table-subline">{purchase.seller ? `Seller: ${purchase.seller.name} · Code ${purchase.seller.accountCode || 3}` : 'Store-owned stock'}</small><small className="table-subline">{purchase.invoiceNumber || 'No invoice'} · {formatDate(purchase.purchasedAt)}</small></td>
                    <td>{purchase.items.map((item, index) => <span className="supplier-purchased-item" key={`${purchase._id}-${index}`}>{item.productName || item.product?.name || 'Product'} × {item.quantity} <small>{formatPrice(item.lineTotal)}</small></span>)}</td>
                    <td>{formatPrice(purchase.total)}</td><td>{formatPrice(purchase.amountPaid)}</td><td><strong className={purchase.balanceDue > 0 ? 'supplier-balance-due' : 'supplier-paid'}>{formatPrice(purchase.balanceDue)}</strong></td>
                    <td>{purchase.payments?.length ? purchase.payments.map((payment, index) => <small className="supplier-payment-line" key={`${purchase._id}-payment-${index}`}>{formatPrice(payment.amount)} · {payment.method} · {formatDate(payment.paidAt)}</small>) : <small className="table-subline">No payments yet</small>}</td>
                    <td>{purchase.balanceDue > 0 && <button className="small-action" type="button" onClick={() => { setPaymentPurchase(purchase); setSupplierPayment({ amount: '', method: 'cash', reference: '' }) }}><CircleDollarSign size={13} /> Record payment</button>}</td>
                  </tr>)}
                  {supplierPurchases.length === 0 && <tr><td className="table-empty" colSpan="7">No supplier purchases recorded yet.</td></tr>}
                </tbody></table></div>
              )}
            </section>
          )}

          {!loading && activeSection === 'productSales' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">Store promotions</span><h2>Schedule a product sale</h2></div>
                <span className="panel-count">{productSales.length} sale records</span>
              </div>
              <form className="product-sale-admin-form" onSubmit={saveProductSale}>
                <div className="sale-product-field">
                  <label htmlFor="sale-product-search">Product</label>
                  <div
                    className="supplier-product-picker"
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) {
                        setSaleForm((current) => ({ ...current, productSearchOpen: false }))
                      }
                    }}
                  >
                    <Search size={15} aria-hidden="true" />
                    <input
                      id="sale-product-search"
                      type="search"
                      required
                      autoComplete="off"
                      value={saleForm.productSearch}
                      placeholder="Search products..."
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={saleForm.productSearchOpen}
                      aria-controls={saleForm.productSearchOpen ? 'sale-product-results' : undefined}
                      aria-required="true"
                      aria-invalid={!saleForm.productId && Boolean(saleForm.productSearch)}
                      onFocus={() => setSaleForm((current) => ({ ...current, productSearchOpen: true }))}
                      onChange={(event) => setSaleForm((current) => ({
                        ...current,
                        productId: '',
                        productSearch: event.target.value,
                        productSearchOpen: true,
                      }))}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setSaleForm((current) => ({ ...current, productSearchOpen: false }))
                        } else if (event.key === 'Enter' && filteredSaleProducts.length > 0) {
                          event.preventDefault()
                          selectSaleProduct(filteredSaleProducts[0])
                        }
                      }}
                    />
                    {saleForm.productSearchOpen && (
                      <div className="supplier-product-results" id="sale-product-results" role="listbox" aria-label="Matching products">
                        {!saleProductQuery ? (
                          <p>Type a product name to search.</p>
                        ) : filteredSaleProducts.length > 0 ? filteredSaleProducts.map((product) => {
                          const existingSaleStatus = product.isHotSale
                            ? getSaleStatus({
                              startsAt: product.saleStartsAt || product.createdAt,
                              endsAt: product.saleEndsAt,
                            }, saleNow)
                            : 'ended'
                          const saleAlreadyScheduled = ['active', 'scheduled'].includes(existingSaleStatus)
                          return (
                            <button
                              type="button"
                              role="option"
                              aria-selected={product._id === saleForm.productId}
                              disabled={saleAlreadyScheduled}
                              key={product._id}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => selectSaleProduct(product)}
                            >
                              <span>{product.name}</span>
                              <small>{product.category} · {formatPrice(product.price)}{saleAlreadyScheduled ? ` · ${existingSaleStatus} sale` : ''}</small>
                            </button>
                          )
                        }) : <p>No matching products found.</p>}
                      </div>
                    )}
                  </div>
                  {!saleForm.productId && saleForm.productSearch && <small className="supplier-product-hint">Choose a product from the search results.</small>}
                </div>
                <label>Discount (%)<input type="number" min="1" max="100" step="1" required value={saleForm.discountPercent} onChange={(event) => setSaleForm({ ...saleForm, discountPercent: event.target.value })} /></label>
                <label>Sale starts (PKT)<input type="datetime-local" required value={saleForm.startsAt} onChange={(event) => setSaleForm({ ...saleForm, startsAt: event.target.value })} /></label>
                <label>Sale ends (PKT)<input type="datetime-local" required min={saleForm.startsAt || undefined} value={saleForm.endsAt} onChange={(event) => setSaleForm({ ...saleForm, endsAt: event.target.value })} /></label>
                <button className="primary-button" type="submit" disabled={saleSaving || !saleForm.productId}><BadgePercent size={15} /> Schedule sale</button>
              </form>
              {selectedSaleProduct && Number.isInteger(saleDiscountPercent) && saleDiscountPercent >= 1 && saleDiscountPercent <= 100 && (
                <p className="sale-schedule-price-preview product-sale-preview">
                  <strong>{formatPrice(previewSalePrice)}</strong><del>{formatPrice(selectedSaleProduct.price)}</del><span>Customer price during this sale</span>
                </p>
              )}
              <p className="contact-form-note product-sale-note">Sales are applied automatically on product pages and at checkout, then return to the regular price when the sale ends. All times use Pakistan Standard Time (PKT).</p>
              {saleLoading ? <div className="contact-settings-loading"><AppLoader label="Loading product sale history" /></div> : (
                <div className="admin-table-wrap">
                  <table className="admin-table product-sale-history-table">
                    <thead><tr><th>Product</th><th>Discount</th><th>Sale price</th><th>Sale schedule</th><th>Recorded</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {productSales.map((sale) => {
                        const status = getSaleStatus(sale, saleNow)
                        const salePrice = Math.round((sale.basePrice * (100 - sale.discountPercent) / 100 + Number.EPSILON) * 100) / 100
                        const durationMilliseconds = Date.parse(sale.endsAt) - Date.parse(sale.startsAt)
                        const duration = Number.isFinite(durationMilliseconds) && durationMilliseconds >= 0
                          ? formatSaleCountdown(Math.ceil(durationMilliseconds / 1000))
                          : 'Not available'
                        return (
                          <tr key={`${sale.productId}-${sale._id}`}>
                            <td><strong>{sale.productName}</strong>{sale.legacy && <small className="table-subline">Existing product sale</small>}</td>
                            <td>{sale.discountPercent}%</td>
                            <td><strong>{formatPrice(salePrice)}</strong><small className="table-subline">Was {formatPrice(sale.basePrice)}</small></td>
                            <td><small className="sale-history-datetime">Starts · {formatComplaintDate(sale.startsAt)}</small><small className="sale-history-datetime">Ends · {formatComplaintDate(sale.endsAt)}</small><small className="sale-history-datetime">Duration · {duration}</small></td>
                            <td>{sale.createdAt ? formatComplaintDate(sale.createdAt) : 'Existing sale'}</td>
                            <td><span className={`sale-status-pill sale-status-${status}`}>{status}</span></td>
                            <td>{['active', 'scheduled'].includes(status) && <button type="button" className="small-action danger" onClick={() => endProductSale(sale)}>{status === 'scheduled' ? 'Cancel sale' : 'End sale'}</button>}</td>
                          </tr>
                        )
                      })}
                      {productSales.length === 0 && <tr><td className="table-empty" colSpan="7">No product sales recorded yet. Create a sale above to see its schedule and history here.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {!loading && activeSection === 'cookieConsent' && (
            <section className="admin-panel full-panel cookie-consent-admin">
              <div className="panel-heading">
                <div><span className="eyebrow">Privacy choices</span><h2>Cookie preference activity</h2></div>
                <span className="panel-count">{cookieConsentReport?.total ?? 0} decisions</span>
              </div>
              <p className="cookie-consent-admin-note">
                Counts represent pseudonymous browser choices, not verified individual people. A new choice replaces
                the previous choice for that browser. Browser IDs are hashed before they are stored.
              </p>
              {cookieConsentLoading ? <div className="contact-settings-loading"><AppLoader label="Loading cookie preferences" /></div> : (
                <>
                  <div className="cookie-consent-summary">
                    <article><span><Check size={16} /> Accepted</span><strong>{cookieConsentReport?.accepted ?? 0}</strong></article>
                    <article><span><X size={16} /> Denied</span><strong>{cookieConsentReport?.denied ?? 0}</strong></article>
                    <article><span><Users size={16} /> Total decisions</span><strong>{cookieConsentReport?.total ?? 0}</strong></article>
                    <article><span><ShieldCheck size={16} /> Acceptance rate</span><strong>{cookieConsentReport?.acceptanceRate ?? 0}%</strong></article>
                  </div>
                  <div className="panel-heading cookie-consent-history-heading">
                    <div><span className="eyebrow">Latest activity</span><h3>Recent choices</h3></div>
                    {cookieConsentReport?.latestDecisionAt && <span className="cookie-consent-last-updated">Latest · {formatComplaintDate(cookieConsentReport.latestDecisionAt)}</span>}
                  </div>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Choice</th><th>Policy version</th><th>Date & time</th></tr></thead>
                      <tbody>
                        {(cookieConsentReport?.recentChoices || []).map((choice) => (
                          <tr key={`${choice._id}-${choice.decidedAt}`}>
                            <td><span className={`cookie-choice-pill cookie-choice-${choice.choice}`}>{choice.choice === 'accepted' ? 'Accepted' : 'Denied'}</span></td>
                            <td>{choice.policyVersion}</td>
                            <td>{formatComplaintDate(choice.decidedAt)}</td>
                          </tr>
                        ))}
                        {!cookieConsentReport?.recentChoices?.length && (
                          <tr><td className="table-empty" colSpan="3">No cookie preferences have been recorded yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          )}

          {!loading && activeSection === 'coupons' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Store promotions</span><h2>Manage coupon codes</h2></div><span className="panel-count">{coupons.length} total</span></div>
              <form className="coupon-admin-form" onSubmit={saveCoupon}>
                <label>Coupon code<input required minLength="3" maxLength="24" pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,23}" value={couponForm.code} onChange={(event) => setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })} placeholder="WELCOME10" /></label>
                <label>Discount (%)<input type="number" min="1" max="100" step="1" required value={couponForm.discountPercent} onChange={(event) => setCouponForm({ ...couponForm, discountPercent: event.target.value })} /></label>
                <label>Expiry (optional)<input type="datetime-local" value={couponForm.expiresAt} onChange={(event) => setCouponForm({ ...couponForm, expiresAt: event.target.value })} /></label>
                <div className="coupon-products-field">
                  <label htmlFor="coupon-product-search">Products (blank = all)</label>
                  <div className="coupon-product-search">
                    <Search size={15} aria-hidden="true" />
                    <input
                      id="coupon-product-search"
                      type="search"
                      value={couponProductSearch}
                      onChange={(event) => setCouponProductSearch(event.target.value)}
                      placeholder="Search products..."
                      aria-label="Search products for coupon"
                    />
                  </div>
                  {couponForm.productIds.length > 0 && (
                    <div className="coupon-selected-products" aria-label="Selected products">
                      {couponForm.productIds.map((productId) => {
                        const selected = activeCouponProducts.find((product) => product._id === productId)
                        return selected ? (
                          <button type="button" key={productId} onClick={() => toggleCouponProduct(productId)} aria-label={`Remove ${selected.name}`}>
                            {selected.name}<X size={12} />
                          </button>
                        ) : null
                      })}
                    </div>
                  )}
                  <div className="coupon-product-results" role="group" aria-label="Select products this coupon applies to">
                    {filteredCouponProducts.map((product) => (
                      <label className="coupon-product-option" key={product._id}>
                        <input type="checkbox" checked={couponForm.productIds.includes(product._id)} onChange={() => toggleCouponProduct(product._id)} />
                        <span>{product.name}</span>
                      </label>
                    ))}
                    {filteredCouponProducts.length === 0 && <span className="coupon-product-empty">No matching products.</span>}
                  </div>
                </div>
                <button className="primary-button" type="submit" disabled={couponSaving}><Plus size={15} /> Create coupon</button>
              </form>
              <p className="contact-form-note coupon-admin-note">Leave Products blank for a storewide coupon, or select one or more products. Product-only offers appear on matching product pages and only discount eligible items.</p>
              {couponLoading ? <div className="contact-settings-loading"><AppLoader label="Loading coupons" /></div> : (
                <>
                  <p className="coupon-analytics-note">Usage counts include non-cancelled orders. Customers are counted once per coupon, and savings are shown separately by currency.</p>
                  <div className="admin-table-wrap"><table className="admin-table coupon-performance-table"><thead><tr><th>Code</th><th>Discount</th><th>Uses</th><th>Customers</th><th>Total relief</th><th>Applies to</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead><tbody>
                    {coupons.map((coupon) => {
                      const savings = Object.entries(coupon.reliefByCurrency || {}).filter(([, amount]) => amount > 0)
                      const displayedSavings = savings.length ? savings : [['PKR', 0]]
                      return (
                        <tr key={coupon._id}>
                          <td><strong>{coupon.code}</strong></td>
                          <td>{coupon.discountPercent}%</td>
                          <td><span className="coupon-metric-value">{coupon.usageCount ?? 0}</span><small className="coupon-metric-label">orders</small></td>
                          <td><span className="coupon-metric-value">{coupon.uniqueCustomerCount ?? 0}</span><small className="coupon-metric-label">unique users</small></td>
                          <td><div className="coupon-relief-values">{displayedSavings.map(([currency, amount]) => <strong key={currency}>{formatPrice(amount, currency)}</strong>)}</div></td>
                          <td>{coupon.productIds?.length
                            ? coupon.productIds.map((productId) => products.find((product) => product._id === productId)?.name || 'Unavailable product').join(', ')
                            : 'All products'}</td>
                          <td>{coupon.expiresAt ? formatDate(coupon.expiresAt) : 'No expiry'}</td>
                          <td><span className={coupon.isActive ? 'status-pill status-delivered' : 'status-pill status-cancelled'}>{coupon.isActive ? 'Active' : 'Inactive'}</span></td>
                          <td><div className="table-actions"><button type="button" className="small-action" onClick={() => toggleCoupon(coupon)}>{coupon.isActive ? 'Deactivate' : 'Activate'}</button><button type="button" className="small-action danger" onClick={() => removeCoupon(coupon)}><Trash2 size={13} /> Delete</button></div></td>
                        </tr>
                      )
                    })}
                    {coupons.length === 0 && <tr><td className="table-empty" colSpan="9">No coupon codes yet. Create one above to show it in the storefront banner.</td></tr>}
                  </tbody></table></div>
                </>
              )}
            </section>
          )}

          {!loading && activeSection === 'orders' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Fulfilment</span><h2>Customer orders</h2></div><span className="panel-count">{orders.length} total</span></div>
              <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Delivery</th><th>Total</th><th>Payment</th><th>Placed</th><th>Status</th></tr></thead><tbody>
                {orders.map((order) => <tr key={order._id}>
                  <td><strong>{order.orderNumber}</strong></td>
                  <td>{order.user?.name || 'Account removed'}<small className="table-subline">{order.user?.email}</small><small className="table-subline">Customer ID: {order.user?._id?.toString() || 'Account removed'}</small></td>
                  <td>{order.items.map((item) => `${item.name}${item.color?.name ? ` · Color: ${item.color.name}` : ''}${item.size ? ` · Size: ${item.size}` : ''} × ${item.quantity}`).join(', ')}</td>
                  <td><details className="order-delivery-details"><summary>{order.shippingAddress.city}, {order.shippingAddress.postalCode || 'Postal code not supplied'}</summary><div><span>{order.shippingAddress.fullName}</span><span>{order.shippingAddress.address}</span><span>{order.shippingAddress.phone}</span></div></details></td>
                  <td>{formatPrice(order.total, order.currency || 'USD')}</td>
                  <td><span className="table-subline">{order.paymentMethod === 'safepay' ? 'Safepay card' : (order.paymentMethod || 'cash_on_delivery').replace(/_/g, ' ')}</span><select className={`status-select payment-status-${order.paymentStatus || 'unpaid'}`} value={order.paymentStatus || 'unpaid'} onChange={(event) => changeOrderPaymentStatus(order, event.target.value)} aria-label={`Update payment status for ${order.orderNumber}`}>
                    {['unpaid', 'pending', 'paid', 'failed'].map((status) => <option value={status} key={status}>{status}</option>)}
                  </select>{order.paymentReference && <small className="table-subline">Ref: {order.paymentReference}</small>}
                  {(order.paymentStatus === 'pending' || (order.paymentMethod === 'cash_on_delivery' && order.paymentStatus === 'unpaid')) && <button type="button" className="small-action payment-confirm-button" disabled={isWorking} onClick={() => changeOrderPaymentStatus(order, 'paid')}>Confirm payment</button>}
                  <details className="order-ai-audit">
                    <summary>AI audit · {order.aiAudit?.status === 'completed' ? order.aiAudit.riskLevel : order.aiAudit?.status || 'pending'}</summary>
                    <p>{order.aiAudit?.aiSummary || 'Automated review is pending.'}</p>
                    <small>Location verification: not performed</small>
                  </details>
                  </td>
                  <td>{formatDate(order.createdAt)}</td>
                  <td><select className={`status-select status-${order.status}`} value={order.status} disabled={!statusTransitions[order.status].length} onChange={(event) => changeOrderStatus(order, event.target.value)} aria-label={`Update status for ${order.orderNumber}`}>
                    <option value={order.status}>{order.status}</option>{statusTransitions[order.status].map((status) => <option value={status} key={status}>{status}</option>)}
                  </select>
                    {order.status === 'delivered' && <div className="delivery-email-control">
                      {order.deliveredEmailError
                        ? <small className="delivery-email-error">{order.deliveredEmailError}</small>
                        : order.deliveredEmailSentAt
                          ? <small className="delivery-email-sent">Accepted by mail server · {formatDate(order.deliveredEmailSentAt)}</small>
                          : <small className="delivery-email-error">Customer has not been notified yet.</small>}
                    </div>}
                  </td>
                </tr>)}
                {orders.length === 0 && <tr><td className="table-empty" colSpan="8">No orders have been placed yet.</td></tr>}
              </tbody></table></div>
            </section>
          )}

          {!loading && activeSection === 'settlements' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">Marketplace · Manual payouts</span><h2>Seller settlements</h2></div>
                <span className="panel-count">{marketplaceSettlements.filter(({ canSettle }) => canSettle).length} ready</span>
              </div>
              <p className="seller-settlement-admin-note">Payouts can be recorded only after the customer payment is confirmed and the seller’s items are marked delivered. The 5% commission and payout amount are saved from checkout.</p>
              {settlementLoading ? <div className="contact-settings-loading"><AppLoader label="Loading seller settlements" /></div> : (
                <div className="admin-table-wrap"><table className="admin-table">
                  <thead><tr><th>Order</th><th>Seller</th><th>Items</th><th>Gross</th><th>5% commission</th><th>Seller payout</th><th>Settlement status</th><th>Action</th></tr></thead>
                  <tbody>
                    {marketplaceSettlements.map((settlement) => (
                      <tr key={`${settlement.orderId}-${settlement.sellerId}`}>
                        <td><strong>{settlement.orderNumber}</strong><small className="table-subline">{formatDate(settlement.orderCreatedAt)}</small></td>
                        <td>{settlement.sellerName}<small className="table-subline">{settlement.sellerEmail}</small></td>
                        <td>{settlement.products.map((item) => `${item.name} × ${item.quantity} (${item.fulfillmentStatus})`).join(', ')}</td>
                        <td>{formatPrice(settlement.grossAmount, settlement.currency)}</td>
                        <td>{formatPrice(settlement.commissionAmount, settlement.currency)}</td>
                        <td><strong>{formatPrice(settlement.payoutAmount, settlement.currency)}</strong></td>
                        <td><span className={`status-pill ${settlement.status === 'settled' ? 'status-delivered' : settlement.canSettle ? 'status-confirmed' : 'status-pending'}`}>{settlement.status === 'settled' ? 'Settled' : settlement.canSettle ? 'Ready to settle' : settlement.blockReason}</span>
                          {settlement.settledAt && <small className="table-subline">{formatDate(settlement.settledAt)} · {settlement.paymentMethod?.replace(/_/g, ' ')}</small>}
                          {settlement.paymentReference && <small className="table-subline">Ref: {settlement.paymentReference}</small>}
                        </td>
                        <td>{settlement.canSettle
                          ? <button type="button" className="small-action payment-confirm-button" onClick={() => openSettlementEditor(settlement)}><CircleDollarSign size={13} /> Record payout</button>
                          : <span className="table-subline">{settlement.settledBy ? `Recorded by ${settlement.settledBy}` : settlement.blockReason}</span>}
                        </td>
                      </tr>
                    ))}
                    {marketplaceSettlements.length === 0 && <tr><td className="table-empty" colSpan="8">No marketplace seller orders have been placed yet.</td></tr>}
                  </tbody>
                </table></div>
              )}
              {marketplaceSettlements.length >= 150 && <p className="seller-list-limit">Showing the latest 150 settlement records.</p>}
            </section>
          )}

          {!loading && activeSection === 'reviews' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Customer feedback</span><h2>Product reviews</h2></div><span className="panel-count">{reviews.length} total</span></div>
              {reviews.length === 0 ? (
                <p className="table-empty">No customer reviews yet. Delivered customers can submit a review from a product page or order email.</p>
              ) : (
                <div className="admin-review-grid">
                  {reviews.map((review) => (
                    <article className="admin-review-card" key={review._id}>
                      <div className="admin-review-product">
                        {review.product?.imageUrl && <img src={resolveMediaUrl(review.product.imageUrl)} alt="" />}
                        <div><strong>{review.product?.name || 'Unavailable product'}</strong><small>{review.product?.category}</small></div>
                      </div>
                      <div className="admin-review-rating" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }, (_, index) => <Star key={index} size={14} fill={index < review.rating ? 'currentColor' : 'none'} />)}
                        <strong>{review.rating}.0</strong>
                      </div>
                      <p>{review.comment}</p>
                      <div className="admin-review-meta"><span><strong>{review.user?.name || 'Customer'}</strong><small>{review.user?.email}</small></span><small>{review.order?.orderNumber} · {formatDate(review.createdAt)}</small></div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {!loading && activeSection === 'complaints' && (
            <section className="admin-panel full-panel complaint-admin-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">Customer care / Inbox</span><h2>Customer complaints</h2></div>
                <span className="panel-count">{complaints.length} received</span>
              </div>
              {complaintLoading ? (
                <div className="complaint-loading"><AppLoader label="Loading customer messages" /></div>
              ) : complaints.length === 0 ? (
                <p className="table-empty">No complaints received yet. Customer messages will appear here.</p>
              ) : (
                <div className="complaint-admin-list">
                  {complaints.map((complaint) => {
                    const contactMethod = complaintContactMethods[complaint._id] || 'email'
                    const whatsappUrl = getWhatsAppUrl(complaint.phoneNumber || '')
                    const isComplaintOpen = Boolean(openComplaintIds[complaint._id])
                    return (
                    <article className="complaint-admin-card" key={complaint._id}>
                      <div className="complaint-admin-card-heading">
                        <div><p className="eyebrow">Complaint · {complaint._id.slice(-6).toUpperCase()}</p><h2>{complaint.name}</h2><p className="complaint-card-subject">{complaint.subject}</p></div>
                        <div className="complaint-admin-card-controls">
                          <span className={`complaint-status-pill complaint-status-${complaint.status}`}>{complaint.status.replace(/_/g, ' ')}</span>
                          <button
                            type="button"
                            className="small-action complaint-open-toggle"
                            aria-expanded={isComplaintOpen}
                            aria-controls={`complaint-details-${complaint._id}`}
                            onClick={() => setOpenComplaintIds((current) => ({ ...current, [complaint._id]: !current[complaint._id] }))}
                          >
                            {isComplaintOpen ? <X size={14} /> : <Eye size={14} />}
                            {isComplaintOpen ? 'Close complaint' : 'Open complaint'}
                          </button>
                        </div>
                      </div>
                      {isComplaintOpen && <div className="complaint-admin-details" id={`complaint-details-${complaint._id}`}>
                      <div className="complaint-admin-meta">
                        <div><small>Customer</small><strong>{complaint.name}</strong><a href={`mailto:${complaint.email}`}>{complaint.email}</a></div>
                        <div><small><Clock3 size={13} /> Received</small><strong>{formatComplaintDate(complaint.createdAt)}</strong></div>
                        <div><small>Order reference</small><strong>{complaint.orderNumber || 'Not provided'}</strong></div>
                        {complaint.phoneNumber && <div><small>Phone</small><strong>{complaint.phoneNumber}</strong></div>}
                      </div>
                      <div className="complaint-customer-message"><span>Customer message</span><p>{complaint.message}</p></div>
                      <div className="complaint-contact-route">
                        <label htmlFor={`complaint-contact-${complaint._id}`}>Contact customer via
                          <select
                            id={`complaint-contact-${complaint._id}`}
                            value={contactMethod}
                            onChange={(event) => setComplaintContactMethods((current) => ({ ...current, [complaint._id]: event.target.value }))}
                          >
                            <option value="email">Email · {complaint.email}</option>
                            <option value="phone" disabled={!complaint.phoneNumber}>Phone call · {complaint.phoneNumber || 'not provided'}</option>
                            <option value="whatsapp" disabled={!complaint.phoneNumber || !whatsappUrl}>WhatsApp · {complaint.phoneNumber || 'not provided'}</option>
                          </select>
                        </label>
                        {contactMethod === 'phone' && complaint.phoneNumber && (
                          <a className="small-action" href={`tel:${complaint.phoneNumber.replace(/[^\d+]/g, '')}`}><Phone size={14} /> Call customer</a>
                        )}
                        {contactMethod === 'whatsapp' && whatsappUrl && (
                          <a className="small-action" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={14} /> Open WhatsApp</a>
                        )}
                        <small>Email sends your written reply. Phone and WhatsApp open the customer contact on this device.</small>
                      </div>
                      <div className="complaint-delivery-status" aria-label="Email delivery status">
                        <span className={complaint.adminEmailSent ? 'sent' : 'failed'}><Mail size={13} /> Admin notification {complaint.adminEmailSent ? 'sent' : 'failed'}</span>
                        <span className={complaint.acknowledgementEmailSent ? 'sent' : 'failed'}><Mail size={13} /> Customer confirmation {complaint.acknowledgementEmailSent ? 'sent' : 'failed'}</span>
                      </div>
                      {complaint.replies?.length > 0 && (
                        <div className="complaint-reply-history">
                          <span className="complaint-history-heading">Admin replies</span>
                          {complaint.replies.map((reply) => (
                            <div className="complaint-admin-reply" key={reply._id}>
                              <div><strong>{reply.admin?.name || 'Administrator'}</strong><small>{formatComplaintDate(reply.sentAt)}</small></div>
                              <p>{reply.message}</p>
                              <small className={reply.emailSent ? 'sent' : 'failed'}>{reply.emailSent ? 'Email sent to customer' : 'Email delivery failed'}</small>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="complaint-admin-actions">
                        {complaint.status === 'received' && (
                          <button type="button" className="small-action" disabled={complaintWorkingId === complaint._id} onClick={() => changeComplaintStatus(complaint, 'in_progress')}>
                            <Check size={14} /> Accept complaint
                          </button>
                        )}
                        {complaint.status === 'in_progress' && (
                          <button type="button" className="small-action" title="Changes the dashboard status only. Use Send solution & resolve to email the customer." disabled={complaintWorkingId === complaint._id} onClick={() => changeComplaintStatus(complaint, 'resolved')}>
                            <Check size={14} /> Mark resolved
                          </button>
                        )}
                        {complaint.status === 'resolved' && (
                          <button type="button" className="small-action" disabled={complaintWorkingId === complaint._id} onClick={() => changeComplaintStatus(complaint, 'in_progress')}>
                            <Clock3 size={14} /> Reopen complaint
                          </button>
                        )}
                      </div>
                      {contactMethod === 'email' && <form className="complaint-reply-form" onSubmit={(event) => replyToComplaint(event, complaint)}>
                        <label htmlFor={`complaint-reply-${complaint._id}`}>Send a solution to {complaint.name}</label>
                        <small className="complaint-reply-note">This email goes to {complaint.email}. It resolves the complaint only if delivery succeeds.</small>
                        <textarea
                          id={`complaint-reply-${complaint._id}`}
                          value={complaintReplies[complaint._id] || ''}
                          onChange={(event) => setComplaintReplies((current) => ({ ...current, [complaint._id]: event.target.value }))}
                          minLength={3}
                          maxLength={5000}
                          rows={3}
                          placeholder="Write a helpful response..."
                          required
                        />
                        <button type="submit" className="small-action" disabled={complaintWorkingId === complaint._id}>
                          <Send size={14} /> {complaintWorkingId === complaint._id ? 'Sending solution...' : 'Send solution & resolve'}
                        </button>
                      </form>}
                      </div>}
                    </article>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {!loading && activeSection === 'customers' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Customer & seller accounts</span><h2>Login activity & account controls</h2></div><span className="panel-count">{users.length} accounts</span></div>
              <div className="admin-table-wrap"><table className="admin-table customer-management-table"><thead><tr><th>Account</th><th>Type / code</th><th>Status</th><th>Joined</th><th>Last login</th><th>Login history</th><th>Actions</th></tr></thead><tbody>
                {users.map((customer) => <tr key={customer._id}>
                  <td><strong>{customer.name}</strong><small className="table-subline">{customer.email}</small><small className="table-subline">{customer.username ? `@${customer.username}` : 'No username'}{customer.phoneNumber ? ` · ${customer.phoneNumber}` : ''}</small></td>
                  <td><strong>{customer.accountType === 'seller' ? 'Seller / Supplier' : 'Customer'}</strong><small className="table-subline">Code {customer.accountCode || (customer.accountType === 'seller' ? 3 : 2)}</small></td>
                  <td><span className={customer.isActive === false ? 'status-pill status-cancelled' : 'status-pill status-delivered'}>{customer.isActive === false ? 'Inactive' : 'Active'}</span></td>
                  <td>{new Date(customer.createdAt).toLocaleDateString()}</td>
                  <td>{formatDate(customer.lastLoginAt)}</td>
                  <td><details className="login-history"><summary>{customer.loginHistory.length} sign-ins</summary><div>{customer.loginHistory.slice().reverse().slice(0, 8).map((entry, index) => <time key={`${customer._id}-${entry.loggedInAt}-${index}`}>{formatDate(entry.loggedInAt)}</time>)}</div></details></td>
                  <td><div className="table-actions user-actions">
                    <button type="button" className="small-action" onClick={() => showCustomerDetails(customer)}><Eye size={13} /> Details</button>
                    <button type="button" className="small-action" onClick={() => openUserEditor(customer)}><Pencil size={13} /> Edit</button>
                    <button type="button" className={customer.isActive === false ? 'small-action' : 'small-action danger'} onClick={() => toggleUserActive(customer)}>
                      {customer.isActive === false ? <UserCheck size={13} /> : <UserX size={13} />}{customer.isActive === false ? 'Activate' : 'Deactivate'}
                    </button>
                    <button type="button" className="small-action danger" onClick={() => openUserDelete(customer)}><Trash2 size={13} /> Delete</button>
                  </div></td>
                </tr>)}
                {users.length === 0 && <tr><td className="table-empty" colSpan="6">No customer accounts yet.</td></tr>}
              </tbody></table></div>
            </section>
          )}

          {!loading && activeSection === 'archived' && (
            <section className="admin-panel full-panel">
              <div className="panel-heading"><div><span className="eyebrow">Archived accounts</span><h2>Customers removed from the active dashboard</h2></div><span className="panel-count">{archivedUsers.length} archived</span></div>
              <div className="archive-explainer">Archived customers are inactive and cannot sign in. Their order history remains available to the store.</div>
              <div className="admin-table-wrap"><table className="admin-table customer-management-table"><thead><tr><th>Customer</th><th>Archived</th><th>Last login</th><th>Actions</th></tr></thead><tbody>
                {archivedUsers.map((customer) => <tr key={customer._id}>
                  <td><strong>{customer.name}</strong><small className="table-subline">{customer.email}</small></td>
                  <td>{formatDate(customer.archivedAt)}</td>
                  <td>{formatDate(customer.lastLoginAt)}</td>
                  <td><div className="table-actions user-actions">
                    <button type="button" className="small-action" onClick={() => restoreUser(customer)}><ArrowUpRight size={13} /> Restore</button>
                    <button type="button" className="small-action danger" onClick={() => openUserDelete(customer, true)}><Trash2 size={13} /> Delete from database</button>
                  </div></td>
                </tr>)}
                {archivedUsers.length === 0 && <tr><td className="table-empty" colSpan="4">No archived customer accounts.</td></tr>}
              </tbody></table></div>
            </section>
          )}

          {!loading && activeSection === 'contact' && (
            <section className="admin-panel full-panel contact-settings-panel">
              <div className="panel-heading"><div><span className="eyebrow">Store information</span><h2>Manage contact and payment details</h2></div><button type="button" className="secondary-button email-test-button" disabled={emailTesting} onClick={testEmailDelivery}><Mail size={15} /> {emailTesting ? 'Testing email...' : 'Send test email'}</button></div>
              {contactLoading ? <div className="contact-settings-loading"><AppLoader label="Loading saved contact details" /></div> : (
                <form className="contact-settings-form" onSubmit={saveContactSettings}>
                  <label><span><AtSign size={15} /> Contact email</span><input type="email" maxLength={254} value={contactForm.contactEmail} onChange={(event) => setContactForm({ ...contactForm, contactEmail: event.target.value })} placeholder="hello@yourstore.com" /><small>Order alerts are also sent here. Use a real inbox; example.com addresses cannot receive mail.</small></label>
                  <label><span><Phone size={15} /> Phone number</span><input type="tel" maxLength={30} value={contactForm.phoneNumber} onChange={(event) => setContactForm({ ...contactForm, phoneNumber: event.target.value })} placeholder="+1 555 010 1234" /></label>
                  <label><span><MessageCircle size={15} /> WhatsApp number</span><input type="tel" maxLength={30} value={contactForm.whatsappNumber} onChange={(event) => setContactForm({ ...contactForm, whatsappNumber: event.target.value })} placeholder="+92 300 1234567" /></label>
                  <label><span><Contact size={15} /> TikTok profile URL</span><input type="url" maxLength={300} value={contactForm.tiktokUrl} onChange={(event) => setContactForm({ ...contactForm, tiktokUrl: event.target.value })} placeholder="https://www.tiktok.com/@yourstore" /></label>
                  <label><span><Contact size={15} /> Instagram profile URL</span><input type="url" maxLength={300} value={contactForm.instagramUrl} onChange={(event) => setContactForm({ ...contactForm, instagramUrl: event.target.value })} placeholder="https://www.instagram.com/yourstore" /></label>
                  <div className="settings-form-divider editor-wide"><strong>Manual payment accounts</strong><span>Only add accounts you are authorized to publish. These details will be visible to customers.</span></div>
                  <label>Easypaisa account name<input maxLength={100} value={contactForm.easypaisaAccountName} onChange={(event) => setContactForm({ ...contactForm, easypaisaAccountName: event.target.value })} /></label>
                  <label>Easypaisa account number<input maxLength={30} value={contactForm.easypaisaAccountNumber} onChange={(event) => setContactForm({ ...contactForm, easypaisaAccountNumber: event.target.value })} /></label>
                  <label>JazzCash account name<input maxLength={100} value={contactForm.jazzcashAccountName} onChange={(event) => setContactForm({ ...contactForm, jazzcashAccountName: event.target.value })} /></label>
                  <label>JazzCash account number<input maxLength={30} value={contactForm.jazzcashAccountNumber} onChange={(event) => setContactForm({ ...contactForm, jazzcashAccountNumber: event.target.value })} /></label>
                  <label>Bank name<input maxLength={100} value={contactForm.bankName} onChange={(event) => setContactForm({ ...contactForm, bankName: event.target.value })} /></label>
                  <label>Bank account name<input maxLength={100} value={contactForm.bankAccountName} onChange={(event) => setContactForm({ ...contactForm, bankAccountName: event.target.value })} /></label>
                  <label>Bank account number<input maxLength={34} value={contactForm.bankAccountNumber} onChange={(event) => setContactForm({ ...contactForm, bankAccountNumber: event.target.value })} /></label>
                  <label>Bank IBAN (optional)<input maxLength={34} value={contactForm.bankIban} onChange={(event) => setContactForm({ ...contactForm, bankIban: event.target.value })} /></label>
                  {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
                  <p className="contact-form-note editor-wide">Wallet account name and number must both be provided. Bank details need the bank, account holder, and account number. Blank accounts stay unavailable at checkout.</p>
                  <div className="editor-actions editor-wide"><button type="submit" className="primary-button" disabled={contactSaving}>Save contact and payment details</button></div>
                </form>
              )}
            </section>
          )}
        </div>
      </main>

      {settlementEditor && (
        <div className="seller-editor-backdrop">
          <section className="seller-editor seller-settlement-editor" role="dialog" aria-modal="true" aria-labelledby="seller-settlement-title">
            <header>
              <div><p className="eyebrow">Manual payout record</p><h2 id="seller-settlement-title">Settle {settlementEditor.sellerName}</h2></div>
              <button type="button" className="icon-button" disabled={settlementSaving} onClick={() => setSettlementEditor(null)} aria-label="Close settlement form"><X size={18} /></button>
            </header>
            <p className="seller-settlement-summary">
              Order <strong>{settlementEditor.orderNumber}</strong> · Payout <strong>{formatPrice(settlementEditor.payoutAmount, settlementEditor.currency)}</strong> after a {settlementEditor.commissionPercent}% commission.
            </p>
            <form onSubmit={recordMarketplaceSettlement}>
              <label>How was the seller paid?
                <select required value={settlementForm.paymentMethod} onChange={(event) => setSettlementForm({ ...settlementForm, paymentMethod: event.target.value })}>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="easypaisa">Easypaisa</option>
                  <option value="jazzcash">JazzCash</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other manual method</option>
                </select>
              </label>
              <label>Transaction reference (optional)
                <input maxLength="80" value={settlementForm.paymentReference} onChange={(event) => setSettlementForm({ ...settlementForm, paymentReference: event.target.value })} />
              </label>
              <label>Settlement notes (optional)
                <textarea rows="3" maxLength="500" value={settlementForm.notes} onChange={(event) => setSettlementForm({ ...settlementForm, notes: event.target.value })} />
              </label>
              {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error" />}
              <footer>
                <button type="button" className="secondary-button" disabled={settlementSaving} onClick={() => setSettlementEditor(null)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={settlementSaving}>{settlementSaving ? 'Recording…' : 'Confirm manual payout'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {editor !== null && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setEditor(null) }}>
          <section className="product-editor" role="dialog" aria-modal="true" aria-labelledby="product-editor-title">
            <div className="editor-heading"><div><p className="eyebrow">Catalog management</p><h2 id="product-editor-title">{editor?._id ? 'Edit product' : 'Add a product'}</h2></div><button type="button" className="icon-button" disabled={submitting} aria-label="Close form" onClick={() => setEditor(null)}><X size={20} /></button></div>
            <form className="editor-form" onSubmit={saveProduct}>
              <label>Product name<input required maxLength={140} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Department<select required value={form.department} onChange={(event) => {
                const nextDepartment = departmentCatalog.find(({ slug }) => slug === event.target.value)
                setForm({ ...form, department: event.target.value, category: nextDepartment?.subcategories[0]?.name || '' })
              }}>
                {departmentCatalog.map((department) => <option value={department.slug} key={department.slug}>{department.name}</option>)}
              </select></label>
              <label>Subcategory<select required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {(activeDepartment?.subcategories || []).map((subcategory) => <option value={subcategory.name} key={subcategory.slug}>{subcategory.name}</option>)}
              </select></label>
              <label>Brand<input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} /></label>
              <div className="editor-wide">
                <ImageCropUploader
                  value={form.imageUrl}
                  onChange={(imageUrl) => setForm({ ...form, imageUrl })}
                  uploadPath="/products/admin/image"
                  label="Product image"
                  required
                />
              </div>
              <fieldset className="editor-wide product-gallery-editor">
                <legend>Additional product images</legend>
                <p>Add up to 8 extra angles. Customers can select these images on the product page.</p>
                <div className="product-gallery-editor-list">
                  {form.images.map((imageUrl, index) => (
                    <div className="product-gallery-editor-item" key={`gallery-image-${index}`}>
                      <ImageCropUploader
                        value={imageUrl}
                        onChange={(nextImageUrl) => setForm((current) => ({
                          ...current,
                          images: current.images.map((image, imageIndex) => imageIndex === index ? nextImageUrl : image),
                        }))}
                        uploadPath="/products/admin/image"
                        label={`Gallery image ${index + 1}`}
                      />
                      <button
                        className="product-gallery-remove"
                        type="button"
                        aria-label={`Remove gallery image ${index + 1}`}
                        onClick={() => setForm((current) => ({
                          ...current,
                          images: current.images.filter((_, imageIndex) => imageIndex !== index),
                        }))}
                      >
                        <Trash2 size={15} /> Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="secondary-button product-gallery-add"
                  type="button"
                  disabled={form.images.length >= 8}
                  onClick={() => setForm((current) => ({ ...current, images: [...current.images, ''] }))}
                >
                  <Plus size={15} /> Add gallery image
                </button>
              </fieldset>
              <label>Price (PKR)<input type="number" min="1" step="1" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
              <label>Compare-at price<input type="number" min="0" step="0.01" value={form.compareAtPrice} onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })} /></label>
              <label>Stock quantity<input type="number" min="0" step="1" required value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></label>
              <fieldset className="editor-wide product-color-picker">
                <legend>Product colors</legend>
                <p>Select the colors offered for this product and mark each one as available or not available.</p>
                <div className="product-color-options">
                  {productColorOptions.map((option) => {
                    const selectedColor = form.colors.find((color) => color.name === option.name)
                    return (
                      <div className={selectedColor ? 'product-color-option selected' : 'product-color-option'} key={option.name}>
                        <label className="product-color-choice">
                          <input type="checkbox" checked={Boolean(selectedColor)} onChange={() => toggleProductColor(option)} />
                          <span className="admin-color-swatch" style={{ backgroundColor: option.hex }} />
                          <span>{option.name}</span>
                        </label>
                        {selectedColor && (
                          <label className="product-color-availability">
                            Availability
                            <select
                              value={selectedColor.isAvailable ? 'available' : 'unavailable'}
                              onChange={(event) => setProductColorAvailability(option.name, event.target.value === 'available')}
                            >
                              <option value="available">Available</option>
                              <option value="unavailable">Not available</option>
                            </select>
                          </label>
                        )}
                      </div>
                    )
                  })}
                </div>
              </fieldset>
              <label className="editor-wide">Available sizes (optional)<textarea rows="3" maxLength={660} placeholder={'One size per line, for example:\nS\nM\nL\nXL'} value={form.sizes} onChange={(event) => setForm({ ...form, sizes: event.target.value })} /><small>Only sizes listed here can be selected and ordered for this product. Leave blank for products without sizes.</small></label>
              <label className="editor-checkbox"><input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm({ ...form, isFeatured: event.target.checked })} /> Add to Most Recommended</label>
              <fieldset className="editor-wide product-sale-settings">
                <legend>Sale &amp; promotion schedule</legend>
                <label className="editor-checkbox sale-schedule-toggle"><input type="checkbox" checked={form.isHotSale} onChange={(event) => setForm({ ...form, isHotSale: event.target.checked })} /><span><strong>Enable this product's sale</strong><small>Sale price appears only during the selected date and time range.</small></span></label>
                {form.isHotSale && (
                  <div className="sale-schedule-content">
                    <div className="sale-schedule-grid">
                      <label>Discount (%)<input type="number" min="1" max="100" step="1" required value={form.saleDiscountPercent} onChange={(event) => setForm({ ...form, saleDiscountPercent: event.target.value })} /></label>
                      <label>Sale starts<input type="datetime-local" required value={form.saleStartsAt} onChange={(event) => setForm({ ...form, saleStartsAt: event.target.value })} /></label>
                      <label>Sale ends<input type="datetime-local" required min={form.saleStartsAt || undefined} value={form.saleEndsAt} onChange={(event) => setForm({ ...form, saleEndsAt: event.target.value })} /></label>
                    </div>
                    {Number.isFinite(salePrice) && salePrice > 0 && Number.isFinite(regularPrice) && regularPrice > 0 && Number.isFinite(discount) && discount > 0 && discount <= 100 && (
                      <p className="sale-schedule-price-preview"><strong>{formatPrice(salePrice)}</strong><del>{formatPrice(regularPrice)}</del><span>Customer price during sale</span></p>
                    )}
                    <SaleScheduleStatus startsAt={form.saleStartsAt} endsAt={form.saleEndsAt} />
                    <small className="sale-schedule-note">When the timer reaches zero, the product automatically returns to its regular price.</small>
                  </div>
                )}
              </fieldset>
              <label className="editor-wide">Product description<textarea rows="4" required maxLength={3000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
              <label>Search tags, one per line<textarea rows="2" maxLength={400} value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} /></label>
              <label>SEO title<input maxLength={140} value={form.seoTitle} onChange={(event) => setForm({ ...form, seoTitle: event.target.value })} /></label>
              <label className="editor-wide">SEO description<textarea rows="2" maxLength={320} value={form.seoDescription} onChange={(event) => setForm({ ...form, seoDescription: event.target.value })} /></label>
              <label>Features<textarea rows="3" maxLength={2160} placeholder="One feature per line" value={form.features} onChange={(event) => setForm({ ...form, features: event.target.value })} /></label>
              <label>Ways to use<textarea rows="3" maxLength={2160} placeholder="One suggested use per line" value={form.uses} onChange={(event) => setForm({ ...form, uses: event.target.value })} /></label>
              <label>Material / finish<input maxLength={250} value={form.material} onChange={(event) => setForm({ ...form, material: event.target.value })} /></label>
              <label>Dimensions<input maxLength={250} value={form.dimensions} onChange={(event) => setForm({ ...form, dimensions: event.target.value })} /></label>
              <label className="editor-wide">Care instructions<textarea rows="2" maxLength={500} value={form.careInstructions} onChange={(event) => setForm({ ...form, careInstructions: event.target.value })} /></label>
              {editor?._id && <label className="editor-checkbox editor-wide"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /> Visible in storefront</label>}
              {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
              <div className="editor-actions editor-wide"><button type="button" className="secondary-button" disabled={submitting} onClick={() => setEditor(null)}>Cancel</button><button type="submit" className="primary-button" disabled={submitting}>{editor?._id ? 'Save product' : 'Add product'}</button></div>
            </form>
          </section>
        </div>
      )}

      {userEditor !== null && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isWorking) setUserEditor(null) }}>
          <section className="user-editor" role="dialog" aria-modal="true" aria-labelledby="user-editor-title">
            <div className="editor-heading"><div><p className="eyebrow">Customer account</p><h2 id="user-editor-title">Update customer details</h2></div><button type="button" className="icon-button" disabled={isWorking} aria-label="Close form" onClick={() => setUserEditor(null)}><X size={20} /></button></div>
            <form className="editor-form" onSubmit={saveUser}>
              <label>Name<input required minLength={2} maxLength={100} autoComplete="name" value={userForm.name} onChange={(event) => setUserForm({ ...userForm, name: event.target.value })} /></label>
              <label>Username (optional)<input minLength={3} maxLength={24} pattern="[A-Za-z0-9._]{3,24}" autoComplete="username" value={userForm.username} onChange={(event) => setUserForm({ ...userForm, username: event.target.value.toLowerCase() })} placeholder="3–24 letters, numbers, dots, or underscores" /></label>
              <label>Email<input type="email" required maxLength={254} autoComplete="email" value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} /></label>
              <label>New password (optional)<input type="password" minLength={8} autoComplete="new-password" value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} /><small>Leave blank to keep the current password. If entered, use 8+ characters with an uppercase letter and special character.</small></label>
              {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
              <div className="editor-actions editor-wide"><button type="button" className="secondary-button" disabled={isWorking} onClick={() => setUserEditor(null)}>Cancel</button><button type="submit" className="primary-button" disabled={isWorking}>Save customer</button></div>
            </form>
          </section>
        </div>
      )}

      {deletingUser !== null && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isWorking) setDeletingUser(null) }}>
          <section className="user-editor delete-user-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
            <div className="editor-heading"><div><p className="eyebrow">Confirm customer removal</p><h2 id="delete-user-title">{deleteMode === 'archive' ? 'Archive customer?' : 'Permanently delete customer?'}</h2></div><button type="button" className="icon-button" disabled={isWorking} aria-label="Close confirmation" onClick={() => setDeletingUser(null)}><X size={20} /></button></div>
            <p className="delete-user-copy">Are you sure you want to {deleteMode === 'archive' ? 'archive' : 'permanently delete'} <strong>{deletingUser.name}</strong> ({deletingUser.email})?</p>
            {!deletingUser.isArchived ? (
              <div className="delete-choice">
                <label className="delete-choice-option"><input type="radio" name="user-delete-mode" value="archive" checked={deleteMode === 'archive'} onChange={() => setDeleteMode('archive')} /><span><strong>Remove from active dashboard</strong><small>Archive the account, keep its database record and order history, and prevent sign-in.</small></span></label>
                <label className="delete-choice-option"><input type="radio" name="user-delete-mode" value="permanent" checked={deleteMode === 'permanent'} onChange={() => setDeleteMode('permanent')} /><span><strong>Remove from dashboard and database</strong><small>Permanently delete the customer account from the database. Existing orders are retained.</small></span></label>
              </div>
            ) : <div className="delete-warning"><AlertTriangle size={17} /><span>This archived account will be permanently removed from the database. Existing orders remain in the order history.</span></div>}
            <form className="editor-form delete-confirm-form" onSubmit={deleteUser}>
              <label className="editor-wide">Type the customer email to confirm<input type="email" required autoComplete="off" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} placeholder={deletingUser.email} /></label>
              {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
              <div className="editor-actions editor-wide"><button type="button" className="secondary-button" disabled={isWorking} onClick={() => setDeletingUser(null)}>Cancel</button><button type="submit" className="primary-button destructive-button" disabled={isWorking || deleteConfirmation.trim().toLowerCase() !== deletingUser.email.toLowerCase()}>{deleteMode === 'archive' ? 'Confirm archive' : 'Permanently delete'}</button></div>
            </form>
          </section>
        </div>
      )}

      {customerDetails && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCustomerDetails(null) }}>
          <section className="user-editor customer-details-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-details-title">
            <div className="editor-heading"><div><p className="eyebrow">Customer account history</p><h2 id="customer-details-title">{customerDetails.user.name}</h2></div><button type="button" className="icon-button" aria-label="Close customer details" onClick={() => setCustomerDetails(null)}><X size={20} /></button></div>
            {customerDetails.loading ? <div className="contact-settings-loading"><AppLoader label="Loading customer profile" /></div> : (
              <>
                <div className="customer-details-profile">
                  <span>{customerDetails.user.avatarUrl ? <img src={resolveMediaUrl(customerDetails.user.avatarUrl)} alt="" /> : customerDetails.user.name.slice(0, 1).toUpperCase()}</span>
                  <p><strong>{customerDetails.user.name}</strong><small>Customer profile</small></p>
                </div>
                <div className="customer-bio-grid">
                  <div><small>Username</small><strong>{customerDetails.user.username ? `@${customerDetails.user.username}` : 'Not set'}</strong></div>
                  <div><small>Email</small><strong>{customerDetails.user.email}</strong></div>
                  <div><small>Phone</small><strong>{customerDetails.user.phoneNumber || 'Not provided'}</strong></div>
                  <div><small>Account status</small><strong>{customerDetails.user.isActive === false ? 'Inactive' : 'Active'}</strong></div>
                  <div><small>Joined</small><strong>{formatDate(customerDetails.user.createdAt)}</strong></div>
                  <div><small>Last sign-in</small><strong>{formatDate(customerDetails.user.lastLoginAt)}</strong></div>
                  <div><small>Email verification</small><strong>{customerDetails.user.emailVerifiedAt ? formatDate(customerDetails.user.emailVerifiedAt) : 'Not verified'}</strong></div>
                </div>
                <section className="customer-history-section"><h3>Orders ({customerDetails.orders.length})</h3>
                  {customerDetails.orders.length ? customerDetails.orders.map((order) => <div className="customer-history-row" key={order._id}><span><strong>{order.orderNumber}</strong><small>{formatDate(order.createdAt)}</small></span><span>{order.status} · {order.paymentStatus}</span><strong>{formatPrice(order.total, order.currency || 'PKR')}</strong></div>) : <p>No orders linked to this account.</p>}
                </section>
                <section className="customer-history-section"><h3>Recent activity</h3>
                  {customerDetails.activity.length ? customerDetails.activity.map((entry) => <div className="customer-history-row" key={entry._id}><span><strong>{String(entry.type || 'account activity').replace(/_/g, ' ')}</strong><small>{entry.details}</small></span><time>{formatDate(entry.createdAt)}</time></div>) : <p>No recorded activity yet.</p>}
                </section>
              </>
            )}
          </section>
        </div>
      )}

      {productDetails && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductDetails(null) }}>
          <section className="user-editor product-review-details-dialog" role="dialog" aria-modal="true" aria-labelledby="product-review-details-title">
            <div className="editor-heading">
              <div><p className="eyebrow">Seller product request</p><h2 id="product-review-details-title">{productDetails.product.name}</h2></div>
              <button type="button" className="icon-button" aria-label="Close product details" onClick={() => setProductDetails(null)}><X size={20} /></button>
            </div>
            <div className="product-review-details-content">
              <div className="product-review-details-summary">
                <img src={resolveMediaUrl(productDetails.product.imageUrl)} alt={productDetails.product.name} />
                <div className="customer-bio-grid">
                  <div><small>Seller</small><strong>{productDetails.product.seller?.name || 'Seller'}</strong></div>
                  <div><small>Seller email / account code</small><strong>{productDetails.product.seller?.email || 'Not provided'} · {productDetails.product.seller?.accountCode || 'N/A'}</strong></div>
                  <div><small>Department / category</small><strong>{departmentCatalog.find(({ slug }) => slug === productDetails.product.department)?.name || productDetails.product.department || 'Not set'} · {productDetails.product.category || 'Not set'}</strong></div>
                  <div><small>Brand / price / stock</small><strong>{productDetails.product.brand || 'Not set'} · {formatPrice(productDetails.product.price)} · {productDetails.product.stock} units</strong></div>
                  <div><small>Listing submitted</small><strong>{formatComplaintDate(productDetails.product.submittedAt || productDetails.product.createdAt)}</strong></div>
                  <div><small>Promotion</small><strong>{productDetails.product.isHotSale ? `${productDetails.product.saleDiscountPercent || 0}% sale` : 'No sale'}</strong></div>
                </div>
              </div>
              <section className="customer-history-section">
                <h3>Product information</h3>
                <p>{productDetails.product.description || 'No description provided.'}</p>
                <div className="customer-bio-grid">
                  <div><small>Material</small><strong>{productDetails.product.material || 'Not provided'}</strong></div>
                  <div><small>Dimensions</small><strong>{productDetails.product.dimensions || 'Not provided'}</strong></div>
                  <div><small>Sizes</small><strong>{productDetails.product.sizes?.join(', ') || 'Not provided'}</strong></div>
                  <div><small>Colors</small><strong>{productDetails.product.colors?.map(({ name, isAvailable }) => `${name}${isAvailable ? '' : ' (unavailable)'}`).join(', ') || 'Not provided'}</strong></div>
                  <div><small>Care instructions</small><strong>{productDetails.product.careInstructions || 'Not provided'}</strong></div>
                  <div><small>Features / uses</small><strong>{[...(productDetails.product.features || []), ...(productDetails.product.uses || [])].join(', ') || 'Not provided'}</strong></div>
                </div>
              </section>
              <section className="customer-history-section">
                <h3>Supplier and purchase source</h3>
                {productDetails.loading ? <div className="contact-settings-loading"><AppLoader label="Loading supplier purchase records" /></div>
                  : productDetails.error ? <p className="product-review-details-error" role="alert">{productDetails.error}</p>
                    : productDetailPurchases.length ? productDetailPurchases.map((purchase) => (
                      <article className="product-source-record" key={purchase._id}>
                        <div className="product-source-heading">
                          <strong>{purchase.supplierName}</strong>
                          <time>{formatDate(purchase.purchasedAt)}</time>
                        </div>
                        <p>
                          {purchase.invoiceNumber ? `Invoice ${purchase.invoiceNumber} · ` : ''}
                          {[purchase.supplierPhone, purchase.supplierEmail].filter(Boolean).join(' · ') || 'No supplier contact recorded'}
                        </p>
                        {purchase.matchingItems.map((item, index) => (
                          <div className="customer-history-row" key={`${purchase._id}-${index}`}>
                            <span><strong>{item.productName} · Qty {item.quantity}</strong><small>Unit cost {formatPrice(item.unitCost)}</small></span>
                            <strong>{formatPrice(item.lineTotal)}</strong>
                          </div>
                        ))}
                        <div className="customer-bio-grid product-source-totals">
                          <div><small>Total purchase</small><strong>{formatPrice(purchase.total)}</strong></div>
                          <div><small>Paid to supplier</small><strong>{formatPrice(purchase.amountPaid)}</strong></div>
                          <div><small>Balance due</small><strong>{formatPrice(purchase.balanceDue)}</strong></div>
                        </div>
                        {purchase.payments?.length > 0 && (
                          <div className="product-source-payments">
                            {purchase.payments.map((payment, index) => <small key={`${purchase._id}-payment-${index}`}>Payment {formatPrice(payment.amount)} · {payment.method} · {formatDate(payment.paidAt)}{payment.reference ? ` · ${payment.reference}` : ''}</small>)}
                          </div>
                        )}
                        {purchase.notes && <p className="product-source-notes">Notes: {purchase.notes}</p>}
                      </article>
                    )) : <p>No supplier purchase is recorded for this product. Source information is only available when entered in the supplier ledger.</p>}
              </section>
            </div>
          </section>
        </div>
      )}

      {paymentPurchase && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isWorking) setPaymentPurchase(null) }}>
          <section className="user-editor" role="dialog" aria-modal="true" aria-labelledby="supplier-payment-title">
            <div className="editor-heading"><div><p className="eyebrow">Supplier payment</p><h2 id="supplier-payment-title">Pay {paymentPurchase.supplierName}</h2></div><button type="button" className="icon-button" disabled={isWorking} aria-label="Close payment form" onClick={() => setPaymentPurchase(null)}><X size={20} /></button></div>
            <p className="delete-user-copy">Remaining balance: <strong>{formatPrice(paymentPurchase.balanceDue)}</strong></p>
            <form className="editor-form" onSubmit={saveSupplierPayment}>
              <label>Payment amount (PKR)<input type="number" min="0.01" max={paymentPurchase.balanceDue} step="0.01" required value={supplierPayment.amount} onChange={(event) => setSupplierPayment({ ...supplierPayment, amount: event.target.value })} /></label>
              <label>Payment method<select value={supplierPayment.method} onChange={(event) => setSupplierPayment({ ...supplierPayment, method: event.target.value })}><option value="cash">Cash</option><option value="bank">Bank</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="other">Other</option></select></label>
              <label className="editor-wide">Reference (optional)<input maxLength={100} value={supplierPayment.reference} onChange={(event) => setSupplierPayment({ ...supplierPayment, reference: event.target.value })} /></label>
              {error && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error editor-wide" />}
              <div className="editor-actions editor-wide"><button type="button" className="secondary-button" disabled={isWorking} onClick={() => setPaymentPurchase(null)}>Cancel</button><button type="submit" className="primary-button" disabled={isWorking}>Record payment</button></div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

export default AdminDashboard
