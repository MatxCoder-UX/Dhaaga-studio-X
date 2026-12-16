import mongoose from 'mongoose';

const complaintReplySchema = new mongoose.Schema({
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sentAt: { type: Date, required: true, default: Date.now },
  emailSent: { type: Boolean, default: false },
});

const complaintSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phoneNumber: { type: String, trim: true, maxlength: 30, default: '' },
    orderNumber: { type: String, trim: true, maxlength: 80, default: '' },
    sellers: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [], index: true },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
      type: String,
      enum: ['received', 'in_progress', 'resolved'],
      default: 'received',
      index: true,
    },
    adminEmailSent: { type: Boolean, default: false },
    acknowledgementEmailSent: { type: Boolean, default: false },
    acceptedAt: { type: Date, default: null },
    acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    replies: { type: [complaintReplySchema], default: [] },
  },
  { timestamps: true },
);

complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ orderNumber: 1, createdAt: -1 });

export default mongoose.model('Complaint', complaintSchema);
