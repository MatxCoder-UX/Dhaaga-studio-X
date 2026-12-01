import { Router } from 'express';
import { getContactSettings, updateContactSettings } from '../controllers/settingsController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/contact', getContactSettings);
router.put('/contact', requireAuth, requireAdmin, updateContactSettings);

export default router;
