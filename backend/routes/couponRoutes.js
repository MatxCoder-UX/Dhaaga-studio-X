import { Router } from 'express';
import {
  createAdminCoupon,
  createSellerCoupon,
  deleteAdminCoupon,
  getActiveCoupons,
  getAdminCoupons,
  updateAdminCoupon,
  updateSellerCoupon,
  validateCoupon,
} from '../controllers/couponController.js';
import { requireAdmin, requireAuth, requireSeller } from '../middleware/auth.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();

router.get('/active', getActiveCoupons);
router.post('/validate', createRequestRateLimit({ keyScope: 'coupon-validate', limit: 30, windowMs: 60 * 1000 }), validateCoupon);
router.post('/seller', requireAuth, requireSeller, createSellerCoupon);
router.patch('/seller/:id', requireAuth, requireSeller, updateSellerCoupon);
router.get('/admin', requireAuth, requireAdmin, getAdminCoupons);
router.post('/admin', requireAuth, requireAdmin, createAdminCoupon);
router.patch('/admin/:id', requireAuth, requireAdmin, updateAdminCoupon);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteAdminCoupon);

export default router;
