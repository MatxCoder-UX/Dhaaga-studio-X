import { Router } from 'express';
import {
  createAdminCoupon,
  deleteAdminCoupon,
  getActiveCoupons,
  getAdminCoupons,
  updateAdminCoupon,
  validateCoupon,
} from '../controllers/couponController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();

router.get('/active', getActiveCoupons);
router.post('/validate', createRequestRateLimit({ keyScope: 'coupon-validate', limit: 30, windowMs: 60 * 1000 }), validateCoupon);
router.get('/admin', requireAuth, requireAdmin, getAdminCoupons);
router.post('/admin', requireAuth, requireAdmin, createAdminCoupon);
router.patch('/admin/:id', requireAuth, requireAdmin, updateAdminCoupon);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteAdminCoupon);

export default router;
