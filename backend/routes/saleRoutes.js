import { Router } from 'express';
import {
  cancelAdminProductSale,
  createAdminProductSale,
  getAdminProductSales,
} from '../controllers/saleController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/admin', requireAuth, requireAdmin, getAdminProductSales);
router.post('/admin', requireAuth, requireAdmin, createAdminProductSale);
router.patch('/admin/:productId/:saleId/cancel', requireAuth, requireAdmin, cancelAdminProductSale);

export default router;
