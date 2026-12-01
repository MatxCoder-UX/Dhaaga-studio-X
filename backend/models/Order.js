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
    color: { type: orderItemColorSchema, default: null },
    size: { type: String, trim: true, maxlength: 32, default: '' },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [orderItemSchema], required: true, validate: (items) => items.length > 0 },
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
    paymentReference: { type: String, trim: true, maxlength: 80, default: '' },
    safepayTrackerId: { type: String, trim: true, maxlength: 100, default: '' },
    paymentExpiresAt: { type: Date, default: null },
    paymentStockReleasedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'],
      default: 'pending',
    },
    deliveredEmailSentAt: { type: Date, default: null },
    deliveredEmailError: { type: String, trim: true, default: '' },
  },
  { timestamps: true },
);

export default mongoose.model('Order', orderSchema);
