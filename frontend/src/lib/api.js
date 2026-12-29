import { formatPrice } from './currency'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export const apiRequest = async (path, options = {}) => {
  const headers = { ...options.headers }
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  if (options.auth) {
    const token = localStorage.getItem('ecommerce-token')
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    body: options.body && typeof options.body !== 'string'
      ? JSON.stringify(options.body)
      : options.body,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'The request could not be completed.')
    error.status = response.status
    error.retryAfterSeconds = data.retryAfterSeconds
    error.callRetryAfterSeconds = data.callRetryAfterSeconds
    throw error
  }
  return data
}

const toCatalogQuery = (filters = {}) => {
  const params = filters instanceof URLSearchParams
    ? new URLSearchParams(filters)
    : new URLSearchParams(Object.entries(filters).flatMap(([key, value]) => (
      value === undefined || value === null || value === '' ? [] : [[key, String(value)]]
    )))
  return params.toString()
}

let pendingProductsRequest

export const getProducts = (filters = {}, options = {}) => {
  const query = toCatalogQuery(filters)
  if (query) return apiRequest(`/products?${query}`, options)
  if (!pendingProductsRequest) {
    pendingProductsRequest = apiRequest('/products').finally(() => {
      pendingProductsRequest = null
    })
  }
  return pendingProductsRequest
}

export const getTopSellingProducts = (filters = {}, options = {}) => {
  const query = toCatalogQuery(filters)
  return apiRequest(`/products/top-selling${query ? `?${query}` : ''}`, options)
}

export const getTrendingProducts = (filters = {}, options = {}) => {
  const query = toCatalogQuery(filters)
  return apiRequest(`/products/trending${query ? `?${query}` : ''}`, options)
}

let pendingProductCategoriesRequest

export const getProductCategories = () => {
  if (!pendingProductCategoriesRequest) {
    pendingProductCategoriesRequest = apiRequest('/products/categories').finally(() => {
      pendingProductCategoriesRequest = null
    })
  }
  return pendingProductCategoriesRequest
}

let pendingPublicContactSettingsRequest

export const getPublicContactSettings = () => {
  if (!pendingPublicContactSettingsRequest) {
    pendingPublicContactSettingsRequest = apiRequest('/settings/contact').finally(() => {
      pendingPublicContactSettingsRequest = null
    })
  }
  return pendingPublicContactSettingsRequest
}

export const resolveMediaUrl = (url = '') => {
  if (!url || /^https?:\/\//i.test(url) || url.startsWith('data:')) return url
  const apiOrigin = API_URL.replace(/\/api\/?$/, '')
  return `${apiOrigin}${url.startsWith('/') ? url : `/${url}`}`
}

export const apiUpload = async (path, file, { auth = false } = {}) => {
  const formData = new FormData()
  formData.append('image', file)
  const headers = {}
  if (auth) {
    const token = localStorage.getItem('ecommerce-token')
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const response = await fetch(`${API_URL}${path}`, { method: 'POST', headers, body: formData })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'Image upload could not be completed.')
    error.status = response.status
    throw error
  }
  return data
}

export { formatPrice }
