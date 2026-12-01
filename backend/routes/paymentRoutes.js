import { Router } from 'express';
import { verifySafepayPayment } from '../controllers/orderController.js';
import { getSafepayPublicConfig } from '../services/safepayService.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/safepay/config', (_req, res) => {
  return res.status(200).json(getSafepayPublicConfig());
});
router.get('/safepay/verify', requireAuth, verifySafepayPayment);

export default router;
