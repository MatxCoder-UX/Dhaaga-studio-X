import mongoose from 'mongoose';

const productColorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    hex: { type: String, required: true, match: /^#[0-9A-F]{6}$/ },
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false },
);

const productSaleHistorySchema = new mongoose.Schema(
  {
    productName: { type: String, required: true, trim: true, maxlength: 140 },
    basePrice: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, required: true, min: 1, max: 100 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date, default: null },
  },
  { _id: true, timestamps: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    seoTitle: { type: String, trim: true, maxlength: 140, default: '' },
    seoDescription: { type: String, trim: true, maxlength: 320, default: '' },
    tags: { type: [{ type: String, trim: true, maxlength: 32 }], default: [] },
    features: { type: [{ type: String, trim: true, maxlength: 180 }], default: [] },
    uses: { type: [{ type: String, trim: true, maxlength: 180 }], default: [] },
    material: { type: String, trim: true, maxlength: 250, default: '' },
    dimensions: { type: String, trim: true, maxlength: 250, default: '' },
    careInstructions: { type: String, trim: true, maxlength: 500, default: '' },
    colors: { type: [productColorSchema], default: [] },
    sizes: { type: [{ type: String, trim: true, maxlength: 32 }], default: [] },
    department: {
      type: String,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      default: 'menswear',
      index: true,
    },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    brand: { type: String, default: 'Dhaaga', trim: true, maxlength: 100 },
    imageUrl: { type: String, required: true, trim: true },
    images: { type: [{ type: String, trim: true, maxlength: 2048 }], default: [] },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, default: 0, min: 0 },
    isHotSale: { type: Boolean, default: false },
    saleDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    saleStartsAt: { type: Date, default: null },
    saleEndsAt: { type: Date, default: null },
    saleHistory: { type: [productSaleHistorySchema], default: [], select: false },
    stock: { type: Number, required: true, min: 0, default: 0 },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    isAdminProduct: { type: Boolean, default: false, index: true },
    approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved', index: true },
    approvalNote: { type: String, trim: true, maxlength: 500, default: '' },
    submittedAt: { type: Date, default: Date.now, index: true },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    rating: { type: Number, default: 4.8, min: 0, max: 5 },
    isActive: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    isDemoProduct: { type: Boolean, default: false },
    catalogImageVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true },
);

productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ name: 'text', description: 'text', category: 'text' });

export default mongoose.model('Product', productSchema);
