import { Router } from 'express';
import {
  getAdminOrders,
  getMyOrders,
  placeOrder,
  applyOrderStatusFromEmail,
  updateOrderPaymentStatus,
  updateOrderStatus,
} from '../controllers/orderController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, placeOrder);
router.post('/email-action', applyOrderStatusFromEmail);
router.get('/mine', requireAuth, getMyOrders);
router.get('/admin', requireAuth, requireAdmin, getAdminOrders);
router.patch('/admin/:id/status', requireAuth, requireAdmin, updateOrderStatus);
router.patch('/admin/:id/payment-status', requireAuth, requireAdmin, updateOrderPaymentStatus);

export default router;
