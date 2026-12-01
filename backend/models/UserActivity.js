import mongoose from 'mongoose';

const userActivitySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['registered', 'signed_in', 'profile_updated', 'order_placed'],
      required: true,
    },
    details: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { timestamps: true },
);

userActivitySchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('UserActivity', userActivitySchema);
