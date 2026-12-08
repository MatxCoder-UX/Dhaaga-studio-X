import { Router } from 'express';
import {
  getAdminUsers,
  getAdminUserActivity,
  getCurrentUser,
  uploadProfileAvatar,
  updateProfile,
  deleteAdminUser,
  callRegistrationCode,
  login,
  sendRegistrationCode,
  updateAdminUser,
  verifyRegistrationCode,
  getSocialAuthConfig,
  startGoogleAuth,
  googleAuthCallback,
  exchangeGoogleLoginCode,
} from '../controllers/authController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { persistUploadedImage, uploadImage, validateUploadedImage } from '../middleware/imageUpload.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  return next();
});

router.post('/register', createRequestRateLimit({ keyScope: 'register-code', limit: 5, windowMs: 15 * 60 * 1000 }), sendRegistrationCode);
router.post('/register/call', createRequestRateLimit({ keyScope: 'register-call', limit: 3, windowMs: 15 * 60 * 1000 }), callRegistrationCode);
router.post('/register/verify', createRequestRateLimit({ keyScope: 'register-verify', limit: 10, windowMs: 15 * 60 * 1000 }), verifyRegistrationCode);
router.get('/social/config', getSocialAuthConfig);
router.get('/google/start', createRequestRateLimit({ keyScope: 'google-start', limit: 10, windowMs: 15 * 60 * 1000 }), startGoogleAuth);
router.get('/google/callback', googleAuthCallback);
router.post('/google/exchange', createRequestRateLimit({ keyScope: 'google-exchange', limit: 10, windowMs: 15 * 60 * 1000 }), exchangeGoogleLoginCode);
router.post('/login', createRequestRateLimit({ keyScope: 'login', limit: 10, windowMs: 15 * 60 * 1000 }), login);
router.get('/me', requireAuth, getCurrentUser);
router.patch('/profile', requireAuth, updateProfile);
router.post('/profile/avatar', requireAuth, uploadImage.single('image'), validateUploadedImage, persistUploadedImage, uploadProfileAvatar);
router.get('/admin/users', requireAuth, requireAdmin, getAdminUsers);
router.get('/admin/users/:id/activity', requireAuth, requireAdmin, getAdminUserActivity);
router.patch('/admin/users/:id', requireAuth, requireAdmin, updateAdminUser);
router.delete('/admin/users/:id', requireAuth, requireAdmin, deleteAdminUser);

export default router;
