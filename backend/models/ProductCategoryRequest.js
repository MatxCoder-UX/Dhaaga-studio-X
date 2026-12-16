import mongoose from 'mongoose';

const productCategoryRequestSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentName: { type: String, required: true, trim: true, maxlength: 60 },
    departmentSlug: { type: String, required: true, lowercase: true, trim: true, maxlength: 64 },
    subcategoryName: { type: String, required: true, trim: true, maxlength: 60 },
    subcategorySlug: { type: String, required: true, lowercase: true, trim: true, maxlength: 64 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    reviewNote: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

productCategoryRequestSchema.index({ departmentSlug: 1, subcategorySlug: 1, status: 1 });
productCategoryRequestSchema.index({ seller: 1, createdAt: -1 });

export default mongoose.model('ProductCategoryRequest', productCategoryRequestSchema);
