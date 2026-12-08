import { Router } from 'express';
import { submitComplaint } from '../controllers/complaintController.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();

router.post('/', createRequestRateLimit({ keyScope: 'complaint-submit', limit: 5, windowMs: 60 * 60 * 1000 }), submitComplaint);

export default router;
