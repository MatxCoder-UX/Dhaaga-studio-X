import mongoose from 'mongoose';

const cookieConsentSchema = new mongoose.Schema(
  {
    visitorHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
      match: /^[a-f0-9]{64}$/,
    },
    choice: { type: String, enum: ['accepted', 'denied'], required: true },
    policyVersion: { type: String, required: true, maxlength: 32 },
    decidedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

cookieConsentSchema.index({ decidedAt: -1 });

export default mongoose.model('CookieConsent', cookieConsentSchema);
