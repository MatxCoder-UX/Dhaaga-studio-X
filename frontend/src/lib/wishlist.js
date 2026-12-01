export const normalizeWishlistIds = (value) => {
  if (!Array.isArray(value)) return []
  return [...new Set(value
    .filter((id) => typeof id === 'string')
    .map((id) => id.trim())
    .filter(Boolean))]
}
