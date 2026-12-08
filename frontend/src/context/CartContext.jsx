import { useState } from 'react'
import CartContext from './cart-context'
const CART_STORAGE_KEY = 'atelier-cart'
const getColorName = (item) => item.color?.name || ''
const getSizeName = (item) => item.size || ''
const hasSameCartLine = (item, productId, colorName, sizeName) => (
  item.product._id === productId
  && getColorName(item) === colorName
  && getSizeName(item) === sizeName
)

const readStoredCart = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter((item) => (
      item?.product?._id
      && Number.isInteger(item.quantity)
      && item.quantity > 0
      && (!item.color || typeof item.color.name === 'string')
      && (item.size == null || typeof item.size === 'string')
    ))
  } catch (error) {
    console.error('Unable to read the shopping cart:', error)
    return []
  }
}

const saveCart = (items) => {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
  } catch (error) {
    console.error('Unable to save the shopping cart:', error)
  }
}

const CartProvider = ({ children }) => {
  const [items, setItems] = useState(readStoredCart)

  const updateItems = (nextItems) => {
    setItems(nextItems)
    saveCart(nextItems)
  }

  const addToCart = (product, quantity = 1, selectedColor = null, selectedSize = '') => {
    if (!product?._id || !Number.isInteger(product.stock) || product.stock < 1) {
      return { added: false, message: 'This product is currently out of stock.' }
    }

    const productColors = Array.isArray(product.colors) ? product.colors : []
    const selectedOption = selectedColor
      ? productColors.find((color) => color.name === selectedColor.name && color.isAvailable !== false)
      : null
    if (productColors.length && !selectedOption) {
      return { added: false, message: 'Choose an available color before adding this product.' }
    }
    if (!productColors.length && selectedColor) {
      return { added: false, message: 'This product no longer has the selected color option.' }
    }
    const productSizes = Array.isArray(product.sizes) ? product.sizes : []
    const requestedSize = typeof selectedSize === 'string' ? selectedSize : ''
    const size = productSizes.find((option) => option.toLowerCase() === requestedSize.toLowerCase()) || ''
    if (productSizes.length && !size) {
      return { added: false, message: 'Choose an available size before adding this product.' }
    }
    if (!productSizes.length && requestedSize) {
      return { added: false, message: 'This product no longer has the selected size option.' }
    }

    const color = selectedOption ? { name: selectedOption.name, hex: selectedOption.hex } : null
    const colorName = color?.name || ''
    const currentItem = items.find((item) => hasSameCartLine(item, product._id, colorName, size))
    const currentQuantity = currentItem?.quantity || 0
    const requestedQuantity = Number.isInteger(quantity) ? quantity : 1
    const otherVariantQuantity = items
      .filter((item) => item.product._id === product._id && !hasSameCartLine(item, product._id, colorName, size))
      .reduce((total, item) => total + item.quantity, 0)
    const remainingStock = Math.max(0, product.stock - otherVariantQuantity)
    const nextQuantity = Math.min(20, remainingStock, currentQuantity + requestedQuantity)

    if (nextQuantity <= currentQuantity) {
      return { added: false, message: `Only ${remainingStock} item${remainingStock === 1 ? '' : 's'} remain across the selected options.` }
    }

    const nextProduct = {
      _id: product._id,
      slug: product.slug,
      name: product.name,
      category: product.category,
      brand: product.brand,
      imageUrl: product.imageUrl,
      price: product.price,
      compareAtPrice: product.compareAtPrice,
      isHotSale: product.isHotSale,
      saleDiscountPercent: product.saleDiscountPercent,
      saleStartsAt: product.saleStartsAt,
      saleEndsAt: product.saleEndsAt,
      stock: product.stock,
      features: product.features || [],
      uses: product.uses || [],
      material: product.material || '',
      dimensions: product.dimensions || '',
      careInstructions: product.careInstructions || '',
      colors: productColors,
      sizes: productSizes,
    }
    const nextItems = currentItem
      ? items.map((item) => hasSameCartLine(item, product._id, colorName, size)
        ? { product: nextProduct, quantity: nextQuantity, color, size }
        : item)
      : [...items, { product: nextProduct, quantity: nextQuantity, color, size }]

    updateItems(nextItems)
    return { added: true, message: `${product.name}${color ? ` · ${color.name}` : ''}${size ? ` · ${size}` : ''} added to your cart.` }
  }

  const setQuantity = (productId, colorName, sizeName, quantity, stock) => {
    if (!Number.isInteger(quantity) || quantity < 1 || stock < 1) return
    const otherVariantQuantity = items
      .filter((item) => item.product._id === productId && !hasSameCartLine(item, productId, colorName, sizeName))
      .reduce((total, item) => total + item.quantity, 0)
    const remainingStock = Math.max(0, stock - otherVariantQuantity)
    const nextQuantity = Math.min(20, remainingStock, quantity)
    if (nextQuantity < 1) return
    updateItems(items.map((item) => hasSameCartLine(item, productId, colorName, sizeName)
      ? { ...item, quantity: nextQuantity }
      : item))
  }

  const removeFromCart = (productId, colorName, sizeName) => {
    updateItems(items.filter((item) => !hasSameCartLine(item, productId, colorName, sizeName)))
  }

  const clearCart = () => updateItems([])

  const value = {
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: items.reduce((total, item) => total + item.product.price * item.quantity, 0),
    addToCart,
    setQuantity,
    removeFromCart,
    clearCart,
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export default CartProvider
