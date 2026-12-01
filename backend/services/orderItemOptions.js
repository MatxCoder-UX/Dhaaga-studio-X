import mongoose from 'mongoose';

export const parseOrderItems = (body = {}) => {
  if (!Array.isArray(body.items) || body.items.length === 0) return { error: 'Choose at least one product.' };

  const itemsByVariant = new Map();
  for (const item of body.items) {
    if (!mongoose.isValidObjectId(item.productId)) return { error: 'A selected product is invalid.' };
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
      return { error: 'Product quantity must be between 1 and 20.' };
    }
    if (item.color != null && typeof item.color !== 'string') {
      return { error: 'Choose a valid product color.' };
    }
    const colorName = typeof item.color === 'string' ? item.color.trim() : '';
    if (colorName.length > 40) return { error: 'Choose a valid product color.' };
    if (item.size != null && typeof item.size !== 'string') {
      return { error: 'Choose a valid product size.' };
    }
    const sizeName = typeof item.size === 'string' ? item.size.trim() : '';
    if (sizeName.length > 32) return { error: 'Choose a valid product size.' };

    const productId = item.productId.toString();
    const variantKey = `${productId}\u0000${colorName.toLowerCase()}\u0000${sizeName.toLowerCase()}`;
    const currentItem = itemsByVariant.get(variantKey);
    itemsByVariant.set(variantKey, {
      productId,
      colorName: currentItem?.colorName || colorName,
      sizeName: currentItem?.sizeName || sizeName,
      quantity: (currentItem?.quantity || 0) + item.quantity,
    });
  }
  return { value: [...itemsByVariant.values()] };
};

export const resolveOrderItemColor = (product, colorName) => {
  const colors = Array.isArray(product.colors) ? product.colors : [];
  const requestedColor = typeof colorName === 'string' ? colorName.trim() : '';

  if (!colors.length) {
    return requestedColor
      ? { error: `${product.name} does not have color options.` }
      : { color: null };
  }

  const selectedColor = colors.find((color) => (
    color.name.toLowerCase() === requestedColor.toLowerCase()
  ));
  if (!selectedColor || selectedColor.isAvailable === false) {
    return { error: `Choose an available color for ${product.name}.` };
  }

  return {
    color: {
      name: selectedColor.name,
      hex: selectedColor.hex,
    },
  };
};

export const resolveOrderItemSize = (product, sizeName) => {
  const sizes = Array.isArray(product.sizes) ? product.sizes : [];
  const requestedSize = typeof sizeName === 'string' ? sizeName.trim() : '';

  if (!sizes.length) {
    return requestedSize
      ? { error: `${product.name} does not have size options.` }
      : { size: '' };
  }

  const selectedSize = sizes.find((size) => size.toLowerCase() === requestedSize.toLowerCase());
  if (!selectedSize) return { error: `Choose an available size for ${product.name}.` };

  return { size: selectedSize };
};
