import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import ProductCategoryRequest from '../models/ProductCategoryRequest.js';
import SupplierPurchase from '../models/SupplierPurchase.js';
import UserActivity from '../models/UserActivity.js';
import RegistrationChallenge from '../models/RegistrationChallenge.js';
import OAuthLoginChallenge from '../models/OAuthLoginChallenge.js';
import { getEmailErrorMessage, isEmailConfigured, logEmailError, sendRegistrationEmail } from '../services/emailService.js';
import { recordUserActivity } from '../services/userActivityService.js';
import { isVoiceConfigured, placeRegistrationCall } from '../services/voiceService.js';

const REGISTRATION_CODE_TTL_MS = 3 * 60 * 1000;
const REGISTRATION_CODE_RESEND_MS = 60 * 1000;
const REGISTRATION_CHALLENGE_RETENTION_MS = 30 * 60 * 1000;
const REGISTRATION_VOICE_CALL_COOLDOWN_MS = 60 * 1000;
const MAX_REGISTRATION_CODE_ATTEMPTS = 5;
const SOCIAL_STATE_COOKIE = 'google_oauth_state';
const OAUTH_LOGIN_CODE_TTL_MS = 2 * 60 * 1000;

const hashRegistrationCode = (email, code) => createHmac('sha256', process.env.JWT_SECRET)
  .update(`${email}:${code}`)
  .digest('hex');

const isValidPassword = (password) =>
  typeof password === 'string'
  && password.length >= 8
  && /[A-Z]/.test(password)
  && /[^A-Za-z0-9\s]/.test(password);

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  username: user.username || '',
  email: user.email,
  phoneNumber: user.phoneNumber || '',
  avatarUrl: user.avatarUrl || '',
  emailVerifiedAt: user.emailVerifiedAt || null,
  role: user.role,
  accountType: user.role === 'admin' ? 'admin' : user.accountType || 'customer',
  accountCode: user.role === 'admin' ? 1 : user.accountType === 'seller' ? 3 : 2,
  sellerApprovalStatus: user.accountType === 'seller' ? (user.sellerApprovalStatus || 'approved') : undefined,
  sellerRejectionReason: user.accountType === 'seller' ? (user.sellerRejectionReason || '') : undefined,
  isActive: user.isActive,
  isArchived: user.isArchived,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt || null,
});

const isValidUsername = (username) => (
  typeof username === 'string'
  && /^[a-zA-Z0-9._]{3,24}$/.test(username)
);

const createToken = (user) =>
  jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '7d' });

const getSocialClientUrl = () =>
  (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');

const getSocialRedirectUri = (provider) =>
  `${(process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '')}/api/auth/${provider}/callback`;

const createSocialState = (provider, accountType) =>
  jwt.sign({ provider, accountType, nonce: randomBytes(18).toString('hex') }, process.env.JWT_SECRET, { expiresIn: '10m' });

const getSocialStateCookie = (state, maxAge) => (
  `${SOCIAL_STATE_COOKIE}=${encodeURIComponent(state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`
  + (process.env.NODE_ENV === 'production' || process.env.VERCEL ? '; Secure' : '')
);

const readSocialStateCookie = (cookieHeader = '') => {
  const cookie = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SOCIAL_STATE_COOKIE}=`));
  if (!cookie) return '';
  try {
    return decodeURIComponent(cookie.slice(SOCIAL_STATE_COOKIE.length + 1));
  } catch {
    return '';
  }
};

const matchesSocialState = (expected, actual) => {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length > 0
    && expectedBuffer.length === actualBuffer.length
    && timingSafeEqual(expectedBuffer, actualBuffer);
};

const verifySocialState = (provider, state) => {
  try {
    const payload = jwt.verify(state, process.env.JWT_SECRET);
    return payload.provider === provider ? payload : null;
  } catch {
    return null;
  }
};

const completeSocialLogin = async ({ email, name, provider, accountType = 'customer' }) => {
  const normalizedEmail = email.trim().toLowerCase();
  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    user = await User.create({
      name: name.trim().slice(0, 100) || `${provider} User`,
      email: normalizedEmail,
      password: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
      emailVerifiedAt: new Date(),
      accountType,
      sellerApprovalStatus: accountType === 'seller' ? 'pending' : 'approved',
    });
  } else if (user.role === 'user' && accountType === 'seller' && user.accountType !== 'seller') {
    user.accountType = 'seller';
    user.sellerApprovalStatus = 'pending';
  }
  if (!user.isActive || user.isArchived) {
    return { error: 'This account is inactive. Contact the store administrator.' };
  }
  if (user.accountType === 'seller' && user.sellerApprovalStatus === 'pending') {
    return { error: 'Your seller account is awaiting administrator approval.' };
  }
  if (user.accountType === 'seller' && user.sellerApprovalStatus === 'rejected') {
    return { error: 'Your seller account was rejected. Contact the store administrator.' };
  }
  user.lastLoginAt = new Date();
  user.loginHistory.push({ loggedInAt: new Date() });
  user.loginHistory = user.loginHistory.slice(-50);
  await user.save();
  await recordUserActivity(user._id, 'signed_in', `${provider} sign-in`);
  return { userId: user._id };
};

export const getSocialAuthConfig = (_req, res) =>
  res.status(200).json({
    google: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()),
  });

export const startGoogleAuth = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return res.redirect(`${getSocialClientUrl()}/login?oauthError=Google%20sign-in%20is%20not%20configured%20yet.`);
  }
  const redirectUri = getSocialRedirectUri('google');
  const requestedAccountType = req.query.accountType;
  const accountType = requestedAccountType === 'seller' ? 'seller' : 'customer';
  const state = createSocialState('google', accountType);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.setHeader('Set-Cookie', getSocialStateCookie(state, 10 * 60));
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
};

export const googleAuthCallback = async (req, res) => {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const expectedState = readSocialStateCookie(req.headers.cookie);
    res.setHeader('Set-Cookie', getSocialStateCookie('', 0));
    const statePayload = verifySocialState('google', state);
    if (!matchesSocialState(expectedState, state) || !statePayload) {
      return res.redirect(`${getSocialClientUrl()}/login?oauthError=The%20Google%20sign-in%20request%20expired.`);
    }
    if (req.query.error || !req.query.code) {
      return res.redirect(`${getSocialClientUrl()}/login?oauthError=Google%20sign-in%20was%20cancelled.`);
    }
    const redirectUri = getSocialRedirectUri('google');
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: req.query.code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.id_token) {
      throw new Error('Google token exchange failed.');
    }
    const profileResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`);
    const profile = await profileResponse.json();
    if (!profileResponse.ok || profile.aud !== process.env.GOOGLE_CLIENT_ID || profile.email_verified !== 'true') {
      throw new Error('Google profile verification failed.');
    }
    const accountType = statePayload.accountType === 'seller' ? 'seller' : 'customer';
    const result = await completeSocialLogin({
      email: profile.email,
      name: profile.name || 'Google Customer',
      provider: 'Google',
      accountType,
    });
    if (result.error) return res.redirect(`${getSocialClientUrl()}/login?oauthError=${encodeURIComponent(result.error)}`);
    const code = randomBytes(32).toString('hex');
    await OAuthLoginChallenge.create({
      codeHash: createHash('sha256').update(code).digest('hex'),
      user: result.userId,
      expiresAt: new Date(Date.now() + OAUTH_LOGIN_CODE_TTL_MS),
    });
    const callbackUrl = new URL('/oauth/callback', getSocialClientUrl());
    callbackUrl.hash = new URLSearchParams({ code }).toString();
    return res.redirect(callbackUrl.toString());
  } catch (error) {
    console.error('Google OAuth callback failed:', error.code || error.message);
    return res.redirect(`${getSocialClientUrl()}/login?oauthError=Google%20sign-in%20could%20not%20be%20completed.`);
  }
};

export const exchangeGoogleLoginCode = async (req, res, next) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!/^[a-f0-9]{64}$/i.test(code)) {
      return res.status(401).json({ message: 'Social sign-in could not be completed. Please try again.' });
    }

    const challenge = await OAuthLoginChallenge.findOneAndDelete({
      codeHash: createHash('sha256').update(code).digest('hex'),
      expiresAt: { $gt: new Date() },
    });
    if (!challenge) {
      return res.status(401).json({ message: 'Social sign-in could not be completed. Please try again.' });
    }

    const user = await User.findById(challenge.user).select('-password');
    if (!user || !user.isActive || user.isArchived) {
      return res.status(403).json({ message: 'This account is inactive. Contact the store administrator.' });
    }

    return res.status(200).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
};

export const sendRegistrationCode = async (req, res, next) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const accountType = body.accountType === 'seller' ? 'seller' : body.accountType === 'customer' || body.accountType == null
      ? 'customer'
      : '';
    const { password } = body;

    if (!name || name.length > 100) {
      return res.status(400).json({ message: 'Enter your name (up to 100 characters).' });
    }
    if (!accountType) {
      return res.status(400).json({ message: 'Choose a customer or seller account.' });
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (phoneNumber && !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
      return res.status(400).json({ message: 'Enter a phone number in international format, such as +923001234567.' });
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters and include an uppercase letter and a special character.',
      });
    }

    if (await User.exists({ email })) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    if (!isEmailConfigured()) {
      return res.status(503).json({
        message: 'Email verification is not configured. Add SMTP_USER and SMTP_PASS to backend/.env.',
      });
    }
    const now = new Date();
    const existingChallenge = await RegistrationChallenge.findOne({ email })
      .select('lastSentAt phoneNumber');
    if (existingChallenge) {
      const waitMs = REGISTRATION_CODE_RESEND_MS - (now.getTime() - existingChallenge.lastSentAt.getTime());
      if (waitMs > 0) {
        return res.status(429).json({
          message: `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.`,
          retryAfterSeconds: Math.ceil(waitMs / 1000),
        });
      }
    }

    const code = randomInt(100000, 1000000).toString();
    const codeExpiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
    const expiresAt = new Date(now.getTime() + REGISTRATION_CHALLENGE_RETENTION_MS);
    const [passwordHash] = await Promise.all([
      bcrypt.hash(password, 12),
      sendRegistrationEmail({ email, name, code }).catch((error) => {
        logEmailError('Registration verification email delivery failed', error)
        const deliveryError = new Error('EMAIL_DELIVERY_FAILED')
        deliveryError.cause = error
        throw deliveryError
      }),
    ]);
    const challengeUpdates = {
      name,
      accountType,
      passwordHash,
      phoneNumber,
      codeHash: hashRegistrationCode(email, code),
      verificationChannel: 'email',
      attempts: 0,
      lastSentAt: now,
      codeExpiresAt,
      expiresAt,
    };

    await RegistrationChallenge.findOneAndUpdate(
      { email },
      { $set: challengeUpdates },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );

    return res.status(200).json({
      message: `A verification code has been sent to ${email}. It expires in 3 minutes.`,
      retryAfterSeconds: REGISTRATION_CODE_RESEND_MS / 1000,
      expiresAt: codeExpiresAt.toISOString(),
    });
  } catch (error) {
    if (error.message === 'EMAIL_DELIVERY_FAILED') {
      return res.status(502).json({ message: getEmailErrorMessage(error.cause) });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    return next(error);
  }
};

export const callRegistrationCode = async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    const now = new Date();
    const challenge = await RegistrationChallenge.findOne({ email });
    if (!challenge || challenge.expiresAt <= now) {
      if (challenge) await RegistrationChallenge.deleteOne({ _id: challenge._id });
      return res.status(400).json({ message: 'This registration request expired. Start registration again.' });
    }
    if (!challenge.phoneNumber) {
      return res.status(400).json({ message: 'Add a phone number before requesting a verification call.' });
    }
    if (challenge.codeExpiresAt > now) {
      const retryAfterSeconds = Math.ceil((challenge.codeExpiresAt.getTime() - now.getTime()) / 1000);
      return res.status(429).json({
        message: `Wait ${retryAfterSeconds} seconds for the current code to expire before requesting a call.`,
        retryAfterSeconds,
        callRetryAfterSeconds: retryAfterSeconds,
      });
    }
    if (!isVoiceConfigured()) {
      return res.status(503).json({ message: 'Voice calling is not configured. Add Twilio settings to backend/.env.' });
    }

    const recentCall = await RegistrationChallenge.findOne({
      phoneNumber: challenge.phoneNumber,
      lastVoiceCallAt: { $gt: new Date(now.getTime() - REGISTRATION_VOICE_CALL_COOLDOWN_MS) },
    }).select('lastVoiceCallAt');
    if (recentCall) {
      const retryAfterSeconds = Math.ceil(
        (recentCall.lastVoiceCallAt.getTime() + REGISTRATION_VOICE_CALL_COOLDOWN_MS - now.getTime()) / 1000,
      );
      return res.status(429).json({
        message: `Please wait ${retryAfterSeconds} seconds before requesting another phone call.`,
        retryAfterSeconds,
        callRetryAfterSeconds: retryAfterSeconds,
      });
    }

    const code = randomInt(100000, 1000000).toString();
    const codeExpiresAt = new Date(now.getTime() + REGISTRATION_CODE_TTL_MS);
    try {
      await placeRegistrationCall({ phoneNumber: challenge.phoneNumber, code });
    } catch (error) {
      console.error('Registration verification call failed:', error.code || 'UNKNOWN');
      return res.status(502).json({ message: 'We could not place the verification call. Check the Twilio settings and try again.' });
    }

    await RegistrationChallenge.findByIdAndUpdate(
      challenge._id,
      {
        $set: {
          codeHash: hashRegistrationCode(email, code),
          verificationChannel: 'voice',
          attempts: 0,
          lastSentAt: now,
          lastVoiceCallAt: now,
          codeExpiresAt,
          expiresAt: new Date(now.getTime() + REGISTRATION_CHALLENGE_RETENTION_MS),
        },
      },
      { runValidators: true },
    );

    return res.status(200).json({
      message: 'A new verification code is being called to your phone. It expires in 3 minutes.',
      expiresAt: codeExpiresAt.toISOString(),
      callRetryAfterSeconds: REGISTRATION_VOICE_CALL_COOLDOWN_MS / 1000,
    });
  } catch (error) {
    return next(error);
  }
};

export const verifyRegistrationCode = async (req, res, next) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: 'Enter the 6-digit verification code you received.' });
    }

    const challenge = await RegistrationChallenge.findOne({ email })
      .select('+passwordHash +codeHash');
    if (!challenge || !challenge.codeExpiresAt || challenge.codeExpiresAt <= new Date()) {
      if (challenge) await RegistrationChallenge.deleteOne({ _id: challenge._id });
      return res.status(400).json({ message: 'This verification code has expired. Request a new code.' });
    }
    if (challenge.attempts >= MAX_REGISTRATION_CODE_ATTEMPTS) {
      await RegistrationChallenge.deleteOne({ _id: challenge._id });
      return res.status(429).json({ message: 'Too many incorrect codes. Request a new verification code.' });
    }

    const expectedHash = Buffer.from(challenge.codeHash, 'hex');
    const submittedHash = Buffer.from(hashRegistrationCode(email, code), 'hex');
    const isCodeValid = expectedHash.length === submittedHash.length
      && timingSafeEqual(expectedHash, submittedHash);
    if (!isCodeValid) {
      const updatedChallenge = await RegistrationChallenge.findOneAndUpdate(
        { _id: challenge._id, attempts: { $lt: MAX_REGISTRATION_CODE_ATTEMPTS } },
        { $inc: { attempts: 1 } },
        { new: true },
      ).select('attempts');
      if (!updatedChallenge || updatedChallenge.attempts >= MAX_REGISTRATION_CODE_ATTEMPTS) {
        await RegistrationChallenge.deleteOne({ _id: challenge._id });
        return res.status(429).json({ message: 'Too many incorrect codes. Request a new verification code.' });
      }
      return res.status(400).json({ message: 'That verification code is incorrect. Check your message and try again.' });
    }

    const verifiedAt = new Date();
    const user = await User.create({
      name: challenge.name,
      email: challenge.email,
      password: challenge.passwordHash,
      accountType: challenge.accountType || 'customer',
      sellerApprovalStatus: challenge.accountType === 'seller' ? 'pending' : 'approved',
      emailVerifiedAt: challenge.verificationChannel === 'email' ? verifiedAt : null,
      phoneNumber: challenge.phoneNumber,
      phoneVerifiedAt: challenge.verificationChannel === 'voice' ? verifiedAt : null,
    });
    await recordUserActivity(user._id, 'registered', 'Account created');
    await RegistrationChallenge.deleteOne({ _id: challenge._id });

    return res.status(201).json({
      message: challenge.verificationChannel === 'voice'
        ? 'Phone verified and account created. Your email address is not verified.'
        : 'Email verified and account created successfully.',
    });
  } catch (error) {
    if (error.code === 11000) {
      const email = typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
      await RegistrationChallenge.deleteOne({ email });
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    return next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    if (!user.isActive || user.isArchived) {
      return res.status(403).json({ message: 'This account is inactive. Contact the store administrator.' });
    }
    if (user.accountType === 'seller' && user.sellerApprovalStatus === 'pending') {
      return res.status(403).json({ message: 'Your seller account is awaiting administrator approval.' });
    }
    if (user.accountType === 'seller' && user.sellerApprovalStatus === 'rejected') {
      return res.status(403).json({ message: `Your seller account was rejected.${user.sellerRejectionReason ? ` Reason: ${user.sellerRejectionReason}` : ''}` });
    }

    const loggedInAt = new Date();
    user.lastLoginAt = loggedInAt;
    user.loginHistory.push({ loggedInAt });
    user.loginHistory = user.loginHistory.slice(-50);
    await user.save();
    await recordUserActivity(user._id, 'signed_in', 'Email and password sign-in');

    return res.status(200).json({
      message: 'Signed in successfully.',
      token: createToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

export const getCurrentUser = (req, res) =>
  res.status(200).json({ user: publicUser(req.user) });

export const updateProfile = async (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    if (!name || name.length > 100) {
      return res.status(400).json({ message: 'Enter your name (up to 100 characters).' });
    }
    if (!isValidUsername(username)) {
      return res.status(400).json({ message: 'Username must be 3–24 characters using letters, numbers, dots, or underscores.' });
    }

    req.user.name = name;
    req.user.username = username;
    await req.user.save();
    await recordUserActivity(req.user._id, 'profile_updated', 'Name or username updated');
    return res.status(200).json({ message: 'Profile updated successfully.', user: publicUser(req.user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That username is already in use.' });
    return next(error);
  }
};

export const uploadProfileAvatar = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose an image to upload.' });
    req.user.avatarUrl = req.file.url || `/uploads/${req.file.filename}`;
    await req.user.save();
    await recordUserActivity(req.user._id, 'profile_updated', 'Profile photo updated');
    return res.status(200).json({
      message: 'Profile photo updated.',
      user: publicUser(req.user),
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminUsers = async (req, res, next) => {
  try {
    const filter = req.query.status === 'archived'
      ? { role: 'user', isArchived: true }
      : { role: 'user', isArchived: { $ne: true } };
    const users = await User.find(filter)
      .select('name username email phoneNumber avatarUrl emailVerifiedAt role accountType accountCode sellerApprovalStatus sellerRejectionReason sellerApprovedAt isActive isArchived archivedAt lastLoginAt loginHistory createdAt')
      .sort({ lastLoginAt: -1, createdAt: -1 })
      .lean();
    return res.status(200).json(users);
  } catch (error) {
    return next(error);
  }
};

export const getAdminUserActivity = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }
    const user = await User.findOne({ _id: req.params.id, role: 'user' });
    if (!user) return res.status(404).json({ message: 'Customer not found.' });
    const [activity, orders] = await Promise.all([
      UserActivity.find({ user: user._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Order.find({ user: user._id })
        .select('orderNumber status paymentStatus total currency createdAt')
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
    ]);
    return res.status(200).json({ user: publicUser(user), activity, orders });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminUser = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    if (user.role !== 'user') {
      return res.status(403).json({ message: 'Administrator accounts cannot be managed from customer tools.' });
    }

    const body = req.body || {};
    const updates = {};
    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 100) {
        return res.status(400).json({ message: 'Enter a user name up to 100 characters.' });
      }
      updates.name = name;
    }
    if (body.email !== undefined) {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Enter a valid email address.' });
      }
      updates.email = email;
    }
    if (body.username !== undefined) {
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      if (!isValidUsername(username)) {
        return res.status(400).json({ message: 'Username must be 3–24 characters using letters, numbers, dots, or underscores.' });
      }
      updates.username = username;
    }
    if (body.password !== undefined && body.password !== '') {
      if (!isValidPassword(body.password)) {
        return res.status(400).json({
          message: 'Password must be at least 8 characters and include an uppercase letter and a special character.',
        });
      }
      updates.password = await bcrypt.hash(body.password, 12);
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') {
        return res.status(400).json({ message: 'Account status must be active or inactive.' });
      }
      updates.isActive = body.isActive;
      if (body.isActive && user.isArchived) {
        updates.isArchived = false;
        updates.archivedAt = null;
      }
    }
    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: 'Provide a name, email, or account status to update.' });
    }

    if (updates.isActive === false) {
      await Product.updateMany(
        { seller: user._id, isActive: true },
        { isActive: false },
      );
      await ProductCategoryRequest.updateMany(
        { seller: user._id, status: 'pending' },
        {
          $set: {
            status: 'rejected',
            reviewNote: 'Seller account is inactive.',
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
          },
        },
      );
    }

    Object.assign(user, updates);
    await user.save();
    recordUserActivity(user._id, 'profile_updated', 'Account details updated by an administrator')
      .catch((activityError) => console.error(`Unable to record administrator account activity for user ${user._id}:`, activityError));
    return res.status(200).json({ message: 'User account updated successfully.', user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That email address or username is already in use.' });
    return next(error);
  }
};

export const deleteAdminUser = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    if (user.role !== 'user' || user._id.equals(req.user._id)) {
      return res.status(403).json({ message: 'This account cannot be deleted from customer management.' });
    }

    const { mode } = req.body || {};
    if (mode === 'archive') {
      await Product.updateMany(
        { seller: user._id, isActive: true },
        { isActive: false },
      );
      await ProductCategoryRequest.updateMany(
        { seller: user._id, status: 'pending' },
        {
          $set: {
            status: 'rejected',
            reviewNote: 'Seller account was archived.',
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
          },
        },
      );
      user.isActive = false;
      user.isArchived = true;
      user.archivedAt = new Date();
      await user.save();
      recordUserActivity(user._id, 'profile_updated', 'Account archived by an administrator')
        .catch((activityError) => console.error(`Unable to record administrator account activity for user ${user._id}:`, activityError));
      return res.status(200).json({ message: 'User moved to the archive. Their order history has been kept.' });
    }
    if (mode === 'permanent') {
      const [ownedProducts, sellerOrders, supplierPurchases, categoryRequests] = await Promise.all([
        Product.exists({ seller: user._id }),
        Order.exists({ 'sellerSettlements.seller': user._id }),
        SupplierPurchase.exists({ seller: user._id }),
        ProductCategoryRequest.exists({ seller: user._id, status: { $in: ['pending', 'approved'] } }),
      ]);
      if (ownedProducts || sellerOrders || supplierPurchases || categoryRequests) {
        return res.status(409).json({
          message: 'This account has marketplace listings, category requests, supplier purchases, or payout history. Archive it instead to preserve ownership and financial records.',
        });
      }
      await Product.updateMany(
        { seller: user._id, isActive: true },
        { isActive: false },
      );
      await User.deleteOne({ _id: user._id });
      return res.status(200).json({ message: 'User permanently deleted from MongoDB. Existing order records were preserved.' });
    }
    return res.status(400).json({ message: 'Choose archive or permanent deletion.' });
  } catch (error) {
    return next(error);
  }
};
