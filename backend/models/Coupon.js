import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      match: /^[A-Z0-9][A-Z0-9_-]{2,23}$/,
    },
    discountPercent: { type: Number, required: true, min: 1, max: 100 },
    productIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
      default: [],
    },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

couponSchema.index({ isActive: 1, expiresAt: 1 });

export default mongoose.model('Coupon', couponSchema);
