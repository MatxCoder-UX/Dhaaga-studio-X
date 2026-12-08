import { Router } from 'express';
import { getCookieConsentReport, recordCookieConsent } from '../controllers/cookieConsentController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();

router.post('/', createRequestRateLimit({ keyScope: 'cookie-consent', limit: 30, windowMs: 60 * 60 * 1000 }), recordCookieConsent);
router.get('/admin', requireAuth, requireAdmin, getCookieConsentReport);

export default router;
