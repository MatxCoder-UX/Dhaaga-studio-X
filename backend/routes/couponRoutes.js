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

const router = Router();

router.get('/active', getActiveCoupons);
router.post('/validate', validateCoupon);
router.get('/admin', requireAuth, requireAdmin, getAdminCoupons);
router.post('/admin', requireAuth, requireAdmin, createAdminCoupon);
router.patch('/admin/:id', requireAuth, requireAdmin, updateAdminCoupon);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteAdminCoupon);

export default router;
