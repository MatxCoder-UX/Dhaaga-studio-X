import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import productDepartments from '../data/productDepartments.js';
import { getApprovedProductDepartments } from '../services/productCategories.js';
import { createProductSaleHistoryEntry, recordProductSaleChange } from '../services/productSales.js';

const slugify = (value) => value
  .toLowerCase()
  .trim()
  .normalize('NFKC')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
  .replace(/^-|-$/g, '');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const buildPublicCatalogFilter = (query = {}) => {
  const filter = { isActive: true, approvalStatus: 'approved' };
  const department = typeof query.department === 'string' ? query.department.trim() : '';
  const category = typeof query.category === 'string' ? query.category.trim() : '';
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const size = typeof query.size === 'string' ? query.size.trim() : '';
  const color = typeof query.color === 'string' ? query.color.trim() : '';
  const minPrice = Number(query.minPrice);
  const maxPrice = Number(query.maxPrice);

  if (department) filter.department = department;
  if (category && category !== 'All') filter.category = category;
  if (search) {
    const safeSearch = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { name: safeSearch },
      { description: safeSearch },
      { category: safeSearch },
      { department: safeSearch },
      { tags: safeSearch },
    ];
  }
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
    filter.price = {};
    if (Number.isFinite(minPrice) && minPrice >= 0) filter.price.$gte = minPrice;
    if (Number.isFinite(maxPrice) && maxPrice >= 0) filter.price.$lte = maxPrice;
    if (!Object.keys(filter.price).length) delete filter.price;
  }
  if (size) filter.sizes = new RegExp(`^${escapeRegex(size)}$`, 'i');
  if (color) {
    filter.colors = {
      $elemMatch: {
        name: new RegExp(`^${escapeRegex(color)}$`, 'i'),
        isAvailable: true,
      },
    };
  }
  if (query.inStock === true || query.inStock === 'true') filter.stock = { $gt: 0 };
  if (query.featured === true || query.featured === 'true') filter.isFeatured = true;
  return filter;
};

const prefixProductFilter = (filter) => Object.fromEntries(Object.entries(filter).map(([key, value]) => {
  if (key === '$or' || key === '$and') return [key, value.map(prefixProductFilter)];
  return [`product.${key}`, value];
}));

const getSalesRankedProducts = async (query, { since } = {}) => {
  const orderMatch = {
    status: { $in: ['confirmed', 'processing', 'shipped', 'delivered'] },
    paymentStatus: { $ne: 'failed' },
  };
  if (since) orderMatch.createdAt = { $gte: since };

  const productFilter = buildPublicCatalogFilter(query);
  delete productFilter.isActive;
  delete productFilter.approvalStatus;
  const sales = await Order.aggregate([
    { $match: orderMatch },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.product',
        unitsSold: { $sum: '$items.quantity' },
      },
    },
    {
      $lookup: {
        from: Product.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'product',
      },
    },
    { $unwind: '$product' },
    {
      $match: {
        'product.isActive': true,
        'product.approvalStatus': 'approved',
        ...prefixProductFilter(productFilter),
      },
    },
    { $sort: { unitsSold: -1, _id: 1 } },
    { $limit: 24 },
    { $project: { _id: 1, unitsSold: 1 } },
  ]);
  if (!sales.length) return [];

  const products = await Product.find({
    _id: { $in: sales.map(({ _id }) => _id) },
    isActive: true,
    approvalStatus: 'approved',
  })
    .select('name slug description department category brand imageUrl price compareAtPrice isHotSale saleDiscountPercent saleStartsAt saleEndsAt stock rating isFeatured createdAt sizes colors.name colors.isAvailable isDemoProduct')
    .lean();
  const productById = new Map(products.map((product) => [product._id.toString(), product]));
  return sales.flatMap(({ _id, unitsSold }) => {
    const product = productById.get(_id.toString());
    return product ? [{ ...product, unitsSold }] : [];
  });
};

const readList = (value) => {
  const entries = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : [];
  return entries
    .filter((entry) => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 12);
};

const readTags = (value, existingTags = []) => {
  const entries = value === undefined
    ? existingTags
    : Array.isArray(value)
      ? value
      : typeof value === 'string'
        ? value.split(/\r?\n/)
        : null;
  if (!Array.isArray(entries) || entries.length > 12) {
    return { error: 'Choose up to 12 product search tags.' };
  }
  if (entries.some((entry) => typeof entry !== 'string')) {
    return { error: 'Each product search tag must be text.' };
  }
  const tags = entries.filter((entry) => typeof entry === 'string').map((entry) => entry.trim()).filter(Boolean);
  if (tags.some((tag) => tag.length > 32)) {
    return { error: 'Each product search tag must be 32 characters or fewer.' };
  }
  return { value: [...new Set(tags)] };
};

export const readProductColors = (value, existingColors = []) => {
  const colors = value === undefined ? existingColors : value;
  if (!Array.isArray(colors) || colors.length > 20) {
    return { error: 'Choose up to 20 valid product colors.' };
  }

  const names = new Set();
  const normalizedColors = [];
  for (const color of colors) {
    const name = typeof color?.name === 'string' ? color.name.trim() : '';
    const hex = typeof color?.hex === 'string' ? color.hex.trim().toUpperCase() : '';
    if (!name || name.length > 40 || !/^#[0-9A-F]{6}$/.test(hex)) {
      return { error: 'Each product color needs a name and a valid six-digit hex color.' };
    }
    if (color.isAvailable !== undefined && typeof color.isAvailable !== 'boolean') {
      return { error: 'Product color availability must be selected.' };
    }
    const normalizedName = name.toLowerCase();
    if (names.has(normalizedName)) {
      return { error: 'Each product color can only be added once.' };
    }
    names.add(normalizedName);
    normalizedColors.push({ name, hex, isAvailable: color.isAvailable !== false });
  }

  return { value: normalizedColors };
};

export const readProductSizes = (value, existingSizes = []) => {
  const sizes = value === undefined
    ? existingSizes
    : Array.isArray(value)
      ? value
      : typeof value === 'string'
        ? value.trim() ? value.split(/\r?\n/) : []
        : null;
  if (!Array.isArray(sizes) || sizes.length > 20) {
    return { error: 'Choose up to 20 valid product sizes.' };
  }

  const names = new Set();
  const normalizedSizes = [];
  for (const size of sizes) {
    const name = typeof size === 'string' ? size.trim() : '';
    if (!name || name.length > 32) return { error: 'Each product size must be 1 to 32 characters.' };
    const normalizedName = name.toLowerCase();
    if (names.has(normalizedName)) return { error: 'Each product size can only be added once.' };
    names.add(normalizedName);
    normalizedSizes.push(name);
  }

  return { value: normalizedSizes };
};

export const readProductImages = (value, existingImages = []) => {
  const images = value === undefined ? existingImages : value;
  if (!Array.isArray(images) || images.length > 8) {
    return { error: 'Choose up to 8 valid product gallery images.' };
  }

  const normalizedImages = [];
  const seenImages = new Set();
  for (const image of images) {
    if (typeof image !== 'string') {
      return { error: 'Each gallery image must be a valid image URL or uploaded image.' };
    }
    const url = image.trim();
    if (!url) continue;
    if (url.length > 2048 || (!/^https?:\/\/\S+$/i.test(url) && !/^\/uploads\/[A-Za-z0-9._-]+$/.test(url))) {
      return { error: 'Each gallery image must be a valid image URL or uploaded image.' };
    }
    if (seenImages.has(url)) continue;
    seenImages.add(url);
    normalizedImages.push(url);
  }

  return { value: normalizedImages };
};

export const readProduct = (body = {}, existingProduct = null, departments = productDepartments) => {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const seoTitle = body.seoTitle === undefined
    ? existingProduct?.seoTitle || ''
    : typeof body.seoTitle === 'string' ? body.seoTitle.trim() : '';
  const seoDescription = body.seoDescription === undefined
    ? existingProduct?.seoDescription || ''
    : typeof body.seoDescription === 'string' ? body.seoDescription.trim() : '';
  const departmentSlug = typeof body.department === 'string'
    ? body.department.trim()
    : existingProduct?.department || '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  const price = Number(body.price);
  const compareAtPrice = body.compareAtPrice === '' || body.compareAtPrice == null
    ? 0
    : Number(body.compareAtPrice);
  const stock = Number(body.stock);
  const isHotSale = body.isHotSale === true;
  const saleDiscountPercent = body.saleDiscountPercent === '' || body.saleDiscountPercent == null
    ? 0
    : Number(body.saleDiscountPercent);
  const requestedSaleStartsAt = body.saleStartsAt ? new Date(body.saleStartsAt) : null;
  const requestedSaleEndsAt = body.saleEndsAt ? new Date(body.saleEndsAt) : null;
  const saleDurationHours = body.saleDurationHours === '' || body.saleDurationHours == null
    ? null
    : Number(body.saleDurationHours);
  const department = departments.find(({ slug }) => slug === departmentSlug);
  const productColors = readProductColors(body.colors, existingProduct?.colors || []);
  const productSizes = readProductSizes(body.sizes, existingProduct?.sizes || []);
  const productImages = readProductImages(body.images, existingProduct?.images || []);
  const productTags = readTags(body.tags, existingProduct?.tags || []);

  if (productColors.error) return { error: productColors.error };
  if (productSizes.error) return { error: productSizes.error };
  if (productImages.error) return { error: productImages.error };
  if (productTags.error) return { error: productTags.error };

  if (!name || !description || !department || !category) {
    return { error: 'Product name, description, department, and subcategory are required.' };
  }
  if (seoTitle.length > 140 || seoDescription.length > 320) {
    return { error: 'SEO title must be 140 characters or fewer and SEO description 320 characters or fewer.' };
  }
  if (!department.subcategories.some((subcategory) => subcategory.name === category)) {
    return { error: 'Choose a subcategory that belongs to the selected department.' };
  }
  if (!slugify(name)) return { error: 'Product name must contain letters or numbers.' };
  if (!Number.isFinite(price) || price <= 0) return { error: 'Enter a valid product price.' };
  if (!Number.isFinite(compareAtPrice) || compareAtPrice < 0 || compareAtPrice < price && compareAtPrice !== 0) {
    return { error: 'Compare-at price must be greater than or equal to the product price.' };
  }
  let saleStartsAt = null;
  let saleEndsAt = null;
  if (isHotSale) {
    if (!Number.isInteger(saleDiscountPercent) || saleDiscountPercent < 1 || saleDiscountPercent > 100) {
      return { error: 'Hot Sale discount must be a whole percentage from 1 to 100.' };
    }
    if (body.saleStartsAt || body.saleEndsAt) {
      if (!requestedSaleStartsAt || !Number.isFinite(requestedSaleStartsAt.getTime())
        || !requestedSaleEndsAt || !Number.isFinite(requestedSaleEndsAt.getTime())
        || requestedSaleEndsAt <= requestedSaleStartsAt) {
        return { error: 'Choose a valid sale start and end time; the end must be after the start.' };
      }
      saleStartsAt = requestedSaleStartsAt;
      saleEndsAt = requestedSaleEndsAt;
    } else if (saleDurationHours !== null) {
      if (!Number.isInteger(saleDurationHours) || saleDurationHours < 1 || saleDurationHours > 720) {
        return { error: 'Hot Sale duration must be from 1 to 720 whole hours.' };
      }
      saleStartsAt = new Date();
      saleEndsAt = new Date(Date.now() + saleDurationHours * 60 * 60 * 1000);
    } else if (
      existingProduct?.isHotSale
      && existingProduct.saleEndsAt
      && existingProduct.saleEndsAt.getTime() > Date.now()
    ) {
      saleStartsAt = existingProduct.saleStartsAt || null;
      saleEndsAt = existingProduct.saleEndsAt;
    } else {
      return { error: 'Choose the sale start and end times.' };
    }
  }
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number of zero or more.' };
  if (!/^https?:\/\/\S+$/i.test(imageUrl) && !/^\/uploads\/[A-Za-z0-9._-]+$/.test(imageUrl)) {
    return { error: 'Enter a valid image URL or upload an image.' };
  }

  return {
    value: {
      name,
      slug: slugify(name),
      description,
      seoTitle,
      seoDescription,
      tags: productTags.value,
      features: readList(body.features),
      uses: readList(body.uses),
      material: typeof body.material === 'string' ? body.material.trim() : '',
      dimensions: typeof body.dimensions === 'string' ? body.dimensions.trim() : '',
      careInstructions: typeof body.careInstructions === 'string' ? body.careInstructions.trim() : '',
      colors: productColors.value,
      sizes: productSizes.value,
      department: department.slug,
      category,
      brand: typeof body.brand === 'string' && body.brand.trim() ? body.brand.trim() : 'Dhaaga',
      imageUrl,
      images: productImages.value,
      price: Math.round(price * 100) / 100,
      compareAtPrice: Math.round(compareAtPrice * 100) / 100,
      isHotSale,
      saleDiscountPercent: isHotSale ? saleDiscountPercent : 0,
      saleStartsAt,
      saleEndsAt,
      stock,
      isActive: body.isActive !== false,
      isFeatured: body.isFeatured === true,
    },
  };
};

export const uploadProductImage = (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose an image to upload.' });
  return res.status(201).json({
    message: 'Product image uploaded.',
    imageUrl: req.file.url || `/uploads/${req.file.filename}`,
  });
};

export const getProductCategories = async (_req, res, next) => {
  try {
    return res.status(200).json(await getApprovedProductDepartments());
  } catch (error) {
    return next(error);
  }
};

export const getProducts = async (req, res, next) => {
  try {
    const filter = buildPublicCatalogFilter(req.query);
    const sortMap = {
      featured: { isFeatured: -1, createdAt: -1 },
      'price-low': { price: 1 },
      'price-high': { price: -1 },
      newest: { createdAt: -1 },
    };
    const sort = sortMap[req.query.sort] || sortMap.featured;
    const products = await Product.find(filter)
      .sort(sort)
      .select('name slug description seoTitle seoDescription tags department category brand imageUrl price compareAtPrice isHotSale saleDiscountPercent saleStartsAt saleEndsAt stock rating isFeatured createdAt sizes colors.name colors.isAvailable isDemoProduct')
      .lean();
    return res.status(200).json(products);
  } catch (error) {
    return next(error);
  }
};

export const getTopSellingProducts = async (req, res, next) => {
  try {
    return res.status(200).json(await getSalesRankedProducts(req.query));
  } catch (error) {
    return next(error);
  }
};

export const getTrendingProducts = async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return res.status(200).json(await getSalesRankedProducts(req.query, { since }));
  } catch (error) {
    return next(error);
  }
};

export const getProductBySlug = async (req, res, next) => {
  try {
    const publicProductFilter = { isActive: true, approvalStatus: 'approved' };
    let product = await Product.findOne({ slug: req.params.slug, ...publicProductFilter }).select('-seller').lean();
    if (!product && mongoose.isValidObjectId(req.params.slug)) {
      product = await Product.findOne({ _id: req.params.slug, ...publicProductFilter }).select('-seller').lean();
    }
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    return res.status(200).json(product);
  } catch (error) {
    return next(error);
  }
};

export const getAdminProducts = async (_req, res, next) => {
  try {
    const products = await Product.find({ department: { $exists: true } })
      .populate('seller', 'name email accountCode')
      .sort({ updatedAt: -1 })
      .lean();
    return res.status(200).json(products);
  } catch (error) {
    return next(error);
  }
};

export const createProduct = async (req, res, next) => {
  try {
    const departments = await getApprovedProductDepartments();
    const result = readProduct(req.body, null, departments);
    if (result.error) return res.status(400).json({ message: result.error });

    const product = await Product.create({
      ...result.value,
      seller: null,
      isAdminProduct: true,
      approvalStatus: 'approved',
      saleHistory: result.value.isHotSale
        ? [createProductSaleHistoryEntry(result.value, result.value)]
        : [],
    });
    const productResponse = product.toObject();
    delete productResponse.saleHistory;
    return res.status(201).json({ message: 'Product added successfully.', product: productResponse });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with this name already exists.' });
    return next(error);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(req.params.id).select('+saleHistory');
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const departments = await getApprovedProductDepartments();
    const result = readProduct(req.body, product, departments);
    if (result.error) return res.status(400).json({ message: result.error });

    recordProductSaleChange(product, result.value, new Date());
    Object.assign(product, result.value);
    await product.save();
    const productResponse = product.toObject();
    delete productResponse.saleHistory;
    return res.status(200).json({ message: 'Product updated successfully.', product: productResponse });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A product with this name already exists.' });
    return next(error);
  }
};

export const reviewSellerProduct = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Select a valid product.' });
  }
  const status = req.body?.status;
  const rejectionReason = typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'Choose approve or reject for this listing.' });
  }
  if (status === 'rejected' && (rejectionReason.length < 5 || rejectionReason.length > 500)) {
    return res.status(400).json({ message: 'Enter a clear rejection reason between 5 and 500 characters.' });
  }
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      seller: { $ne: null },
      approvalStatus: 'pending',
    }).populate('seller', 'name email accountCode isActive isArchived');
    if (!product) return res.status(404).json({ message: 'This seller listing is no longer awaiting review.' });
    if (status === 'approved' && (!product.seller?.isActive || product.seller?.isArchived)) {
      return res.status(409).json({ message: 'This seller account is inactive and its listing cannot be published.' });
    }
    product.approvalStatus = status;
    product.approvalNote = status === 'rejected' ? rejectionReason : '';
    product.rejectionReason = status === 'rejected' ? rejectionReason : '';
    product.submittedAt = product.submittedAt || product.createdAt || new Date();
    product.isActive = status === 'approved';
    await product.save();
    return res.status(200).json({
      message: status === 'approved' ? 'Seller product approved and published.' : 'Seller product rejected.',
      product,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true, runValidators: true },
    );
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    return res.status(200).json({ message: 'Product removed from the storefront.' });
  } catch (error) {
    return next(error);
  }
};
