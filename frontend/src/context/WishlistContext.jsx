import { useCallback, useEffect, useMemo, useState } from 'react'
import { normalizeWishlistIds } from '../lib/wishlist'
import WishlistContext from './wishlist-context'

const STORAGE_KEY = 'atelier-wishlist'

const readWishlist = () => {
  try {
    return normalizeWishlistIds(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]'))
  } catch (error) {
    console.error('Unable to read saved products:', error)
    return []
  }
}

const persistWishlist = (productIds) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(productIds))
    return true
  } catch (error) {
    console.error('Unable to update saved products:', error)
    return false
  }
}

const WishlistProvider = ({ children }) => {
  const [savedProductIds, setSavedProductIds] = useState(readWishlist)

  useEffect(() => {
    const syncWishlist = (event) => {
      if (event.key === null || event.key === STORAGE_KEY) setSavedProductIds(readWishlist())
    }

    window.addEventListener('storage', syncWishlist)
    return () => window.removeEventListener('storage', syncWishlist)
  }, [])

  const toggleFavorite = useCallback((productId) => {
    if (typeof productId !== 'string' || !productId.trim()) return false
    const nextIds = savedProductIds.includes(productId)
      ? savedProductIds.filter((id) => id !== productId)
      : [...savedProductIds, productId]
    if (!persistWishlist(nextIds)) return false
    setSavedProductIds(nextIds)
    return true
  }, [savedProductIds])

  const removeFavorite = useCallback((productId) => {
    const nextIds = savedProductIds.filter((id) => id !== productId)
    if (nextIds.length === savedProductIds.length) return true
    if (!persistWishlist(nextIds)) return false
    setSavedProductIds(nextIds)
    return true
  }, [savedProductIds])

  const isFavorite = useCallback(
    (productId) => savedProductIds.includes(productId),
    [savedProductIds],
  )

  const value = useMemo(() => ({
    savedProductIds,
    toggleFavorite,
    removeFavorite,
    isFavorite,
  }), [isFavorite, removeFavorite, savedProductIds, toggleFavorite])

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export default WishlistProvider
