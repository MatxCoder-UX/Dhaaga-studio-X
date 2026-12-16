import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    username: { type: String, lowercase: true, trim: true, minlength: 3, maxlength: 24, sparse: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    avatarUrl: { type: String, trim: true, maxlength: 500, default: '' },
    password: { type: String, required: true, select: false },
    emailVerifiedAt: { type: Date, default: null },
    phoneNumber: { type: String, default: '', trim: true },
    phoneVerifiedAt: { type: Date, default: null },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    accountType: { type: String, enum: ['customer', 'seller'], default: 'customer' },
    sellerApprovalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved',
      index: true,
    },
    sellerRejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    sellerApprovedAt: { type: Date, default: null },
    sellerApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    accountCode: { type: Number, enum: [1, 2, 3], default: 2 },
    isActive: { type: Boolean, default: true },
    isArchived: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    loginHistory: {
      type: [{ loggedInAt: { type: Date, required: true } }],
      default: [],
    },
  },
  { timestamps: true },
);

userSchema.pre('validate', function setAccountCode() {
  this.accountCode = this.role === 'admin' ? 1 : this.accountType === 'seller' ? 3 : 2;
});

export default mongoose.model('User', userSchema);
