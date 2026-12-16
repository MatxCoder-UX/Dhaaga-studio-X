import mongoose from 'mongoose';

const orderItemColorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    hex: { type: String, required: true, match: /^#[0-9A-F]{6}$/ },
  },
  { _id: false },
);

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    imageUrl: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    fulfillmentStatus: {
      type: String,
      enum: ['pending', 'confirmed', 'shipped', 'delivered'],
      default: 'pending',
    },
    color: { type: orderItemColorSchema, default: null },
    size: { type: String, trim: true, maxlength: 32, default: '' },
  },
  { _id: false },
);

const sellerSettlementSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    grossAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0, default: 0 },
    commissionPercent: { type: Number, required: true, min: 0, max: 100 },
    commissionAmount: { type: Number, required: true, min: 0 },
    payoutAmount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['pending', 'settled'], default: 'pending' },
    settledAt: { type: Date, default: null },
    settledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'easypaisa', 'jazzcash', 'cash', 'other'],
      default: null,
    },
    paymentReference: { type: String, trim: true, maxlength: 80, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [orderItemSchema], required: true, validate: (items) => items.length > 0 },
    sellerSettlements: { type: [sellerSettlementSchema], default: [] },
    shippingAddress: {
      fullName: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      postalCode: { type: String, required: true, trim: true, maxlength: 20 },
    },
    subtotal: { type: Number, required: true, min: 0 },
    couponCode: { type: String, trim: true, uppercase: true, default: '' },
    couponDiscountPercent: { type: Number, min: 0, max: 100, default: 0 },
    couponDiscount: { type: Number, min: 0, default: 0 },
    shippingFee: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['PKR', 'USD'], default: 'USD' },
    paymentMethod: {
      type: String,
      enum: ['cash_on_delivery', 'easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer', 'safepay'],
      default: 'cash_on_delivery',
    },
    paymentStatus: { type: String, enum: ['unpaid', 'pending', 'paid', 'failed'], default: 'unpaid' },
    aiAudit: {
      status: { type: String, enum: ['pending', 'completed', 'unavailable'], default: 'pending' },
      riskLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
      locationVerified: { type: Boolean, default: false },
      aiSummary: { type: String, trim: true, maxlength: 700, default: 'Automated review is pending.' },
      auditedAt: { type: Date, default: null },
    },
    paymentReference: { type: String, trim: true, maxlength: 80, default: '' },
    safepayTrackerId: { type: String, trim: true, maxlength: 100, default: '' },
    paymentSlipUrl: { type: String, trim: true, maxlength: 1_000_000, default: '' },
    paymentSlipReview: {
      status: { type: String, enum: ['pending', 'verified', 'review_needed', 'unavailable', 'failed'], default: 'pending' },
      amountText: { type: String, trim: true, maxlength: 80, default: '' },
      referenceText: { type: String, trim: true, maxlength: 80, default: '' },
      matchAmount: { type: Boolean, default: false },
      matchReference: { type: Boolean, default: false },
      confidence: { type: Number, min: 0, max: 1, default: 0 },
      summary: { type: String, trim: true, maxlength: 700, default: '' },
      reviewedAt: { type: Date, default: null },
    },
    paymentExpiresAt: { type: Date, default: null },
    paymentStockReleasedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
      default: 'pending',
    },
    deliveredEmailSentAt: { type: Date, default: null },
    deliveredEmailError: { type: String, trim: true, default: '' },
  },
  { timestamps: true },
);

orderSchema.index({ 'items.seller': 1, createdAt: -1 });
orderSchema.index({ 'sellerSettlements.seller': 1, createdAt: -1 });

export default mongoose.model('Order', orderSchema);
