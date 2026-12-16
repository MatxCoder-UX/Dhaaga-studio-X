import mongoose from 'mongoose';

const purchaseItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true, trim: true, maxlength: 140 },
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    paidAt: { type: Date, required: true, default: Date.now },
    method: { type: String, enum: ['cash', 'bank', 'easypaisa', 'jazzcash', 'other'], default: 'cash' },
    reference: { type: String, trim: true, maxlength: 100, default: '' },
  },
  { _id: false },
);

const supplierPurchaseSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    supplierName: { type: String, required: true, trim: true, maxlength: 120 },
    supplierPhone: { type: String, trim: true, maxlength: 30, default: '' },
    supplierEmail: { type: String, lowercase: true, trim: true, maxlength: 254, default: '' },
    invoiceNumber: { type: String, trim: true, maxlength: 80, default: '' },
    purchasedAt: { type: Date, required: true },
    items: { type: [purchaseItemSchema], required: true, validate: (items) => items.length > 0 },
    total: { type: Number, required: true, min: 0.01 },
    amountPaid: { type: Number, required: true, min: 0, default: 0 },
    payments: { type: [paymentSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true },
);

supplierPurchaseSchema.index({ purchasedAt: -1 });
supplierPurchaseSchema.index({ supplierName: 1, purchasedAt: -1 });
supplierPurchaseSchema.index({ 'items.product': 1 });

export default mongoose.model('SupplierPurchase', supplierPurchaseSchema);
