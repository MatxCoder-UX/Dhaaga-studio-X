import { Router } from 'express';
import {
  getAdminOrders,
  getMyOrders,
  placeOrder,
  applyOrderStatusFromEmail,
  updateOrderPaymentStatus,
  updateOrderStatus,
} from '../controllers/orderController.js';
import { requireAdmin, requireAuth, requireSeller } from '../middleware/auth.js';
import {
  updateSellerOrderItemStatus,
} from '../controllers/sellerController.js';
import {
  getMarketplaceSettlements,
  settleMarketplaceOrder,
} from '../controllers/settlementController.js';

const router = Router();

router.post('/', requireAuth, placeOrder);
router.post('/email-action', applyOrderStatusFromEmail);
router.get('/mine', requireAuth, getMyOrders);
router.patch('/seller/:id/products/:productId/status', requireAuth, requireSeller, updateSellerOrderItemStatus);
router.get('/admin/settlements', requireAuth, requireAdmin, getMarketplaceSettlements);
router.patch('/admin/:id/settlements/:sellerId', requireAuth, requireAdmin, settleMarketplaceOrder);
router.get('/admin', requireAuth, requireAdmin, getAdminOrders);
router.patch('/admin/:id/status', requireAuth, requireAdmin, updateOrderStatus);
router.patch('/admin/:id/payment-status', requireAuth, requireAdmin, updateOrderPaymentStatus);

export default router;
