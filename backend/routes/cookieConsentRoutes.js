import { Router } from 'express';
import { getCookieConsentReport, recordCookieConsent } from '../controllers/cookieConsentController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', recordCookieConsent);
router.get('/admin', requireAuth, requireAdmin, getCookieConsentReport);

export default router;
