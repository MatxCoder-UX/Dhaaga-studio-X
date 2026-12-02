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
} from '../controllers/authController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { persistUploadedImage, uploadImage } from '../middleware/imageUpload.js';

const router = Router();

router.post('/register', sendRegistrationCode);
router.post('/register/call', callRegistrationCode);
router.post('/register/verify', verifyRegistrationCode);
router.get('/social/config', getSocialAuthConfig);
router.get('/google/start', startGoogleAuth);
router.get('/google/callback', googleAuthCallback);
router.post('/login', login);
router.get('/me', requireAuth, getCurrentUser);
router.patch('/profile', requireAuth, updateProfile);
router.post('/profile/avatar', requireAuth, uploadImage.single('image'), persistUploadedImage, uploadProfileAvatar);
router.get('/admin/users', requireAuth, requireAdmin, getAdminUsers);
router.get('/admin/users/:id/activity', requireAuth, requireAdmin, getAdminUserActivity);
router.patch('/admin/users/:id', requireAuth, requireAdmin, updateAdminUser);
router.delete('/admin/users/:id', requireAuth, requireAdmin, deleteAdminUser);

export default router;
