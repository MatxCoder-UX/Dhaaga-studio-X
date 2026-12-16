import { Router } from 'express';
import {
  chatWithAgent,
  checkSellerProduct,
  chatWithAgentStream,
  getAdminPendingSellerProducts,
  generateSellerProductCopy,
  getAdminAiBriefing,
} from '../controllers/aiController.js';
import { requireAdmin, requireAuth, requireSeller, optionalAuth } from '../middleware/auth.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();
const customerAgentLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-agent',
  limit: 20,
  windowMs: 10 * 60 * 1000,
});
const sellerAgentLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-seller',
  limit: 15,
  windowMs: 10 * 60 * 1000,
});
const adminAgentLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-admin',
  limit: 20,
  windowMs: 10 * 60 * 1000,
});
const adminPendingRequestsLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-admin-pending-requests',
  limit: 25,
  windowMs: 10 * 60 * 1000,
});

router.post('/chat', optionalAuth, customerAgentLimit, chatWithAgent);
router.post('/chat/stream', optionalAuth, customerAgentLimit, chatWithAgentStream);
router.post('/seller/product-copy', requireAuth, requireSeller, sellerAgentLimit, generateSellerProductCopy);
router.post('/seller/product-check', requireAuth, requireSeller, sellerAgentLimit, checkSellerProduct);
router.post('/admin/briefing', requireAuth, requireAdmin, adminAgentLimit, getAdminAiBriefing);
router.get('/admin/pending-products', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminPendingSellerProducts);

export default router;
