import mongoose from 'mongoose';

const agentActivityLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actionType: {
      type: String,
      enum: [
        'seller_approved',
        'seller_rejected',
        'product_approved',
        'product_rejected',
        'payment_confirmed',
        'order_status_changed',
        'complaint_resolved',
        'reminder_drafted',
      ],
      required: true,
      index: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    entityType: { type: String, enum: ['user', 'product', 'order', 'complaint'], required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    undone: { type: Boolean, default: false, index: true },
    undoneAt: { type: Date, default: null },
  },
  { timestamps: true },
);

agentActivityLogSchema.index({ admin: 1, createdAt: -1 });

export default mongoose.model('AgentActivityLog', agentActivityLogSchema);
