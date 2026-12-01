import mongoose from 'mongoose';

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'contact' },
    contactEmail: { type: String, trim: true, lowercase: true, default: '' },
    phoneNumber: { type: String, trim: true, default: '' },
    whatsappNumber: { type: String, trim: true, default: '' },
    tiktokUrl: { type: String, trim: true, default: '' },
    instagramUrl: { type: String, trim: true, default: '' },
    easypaisaAccountName: { type: String, trim: true, default: '' },
    easypaisaAccountNumber: { type: String, trim: true, default: '' },
    jazzcashAccountName: { type: String, trim: true, default: '' },
    jazzcashAccountNumber: { type: String, trim: true, default: '' },
    bankName: { type: String, trim: true, default: '' },
    bankAccountName: { type: String, trim: true, default: '' },
    bankAccountNumber: { type: String, trim: true, default: '' },
    bankIban: { type: String, trim: true, uppercase: true, default: '' },
  },
  { timestamps: true },
);

export default mongoose.model('StoreSettings', storeSettingsSchema);
