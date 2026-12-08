import mongoose from 'mongoose';

const oauthLoginChallengeSchema = new mongoose.Schema(
  {
    codeHash: { type: String, required: true, unique: true, select: false },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

oauthLoginChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('OAuthLoginChallenge', oauthLoginChallengeSchema);
