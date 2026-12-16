import mongoose from 'mongoose';

const registrationChallengeSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    accountType: { type: String, enum: ['customer', 'seller'], default: 'customer' },
    passwordHash: { type: String, required: true, select: false },
    codeHash: { type: String, required: true, select: false },
    phoneNumber: { type: String, default: '', trim: true },
    verificationChannel: { type: String, enum: ['email', 'voice'], default: 'email' },
    attempts: { type: Number, default: 0, min: 0 },
    lastSentAt: { type: Date, required: true },
    lastVoiceCallAt: { type: Date, default: null },
    codeExpiresAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

registrationChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('RegistrationChallenge', registrationChallengeSchema);
