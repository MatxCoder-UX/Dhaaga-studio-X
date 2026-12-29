import { Router } from 'express';
import {
  chatWithAgent,
  checkSellerProduct,
  chatWithAgentStream,
  createAgentLiveVoiceToken,
  getAdminCopilotContext,
  getAdminPendingActivity,
  getAdminPendingSellerProducts,
  generateAdminSpeech,
  generateAgentSpeech,
  transcribeAgentSpeech,
  correctLiveTranscriptScript,
  getAiRuntimeStatus,
  getAgentCapabilities,
  getAdminSellerAccounts,
  updateAdminSellerApproval,
  updateAdminSellerProductApproval,
  confirmAdminOrderPayment,
  updateAdminAgentOrderStatus,
  checkAdminPaymentSlip,
  draftAdminPaymentReminders,
  resolveAdminComplaint,
  getAdminAgentDailySummary,
  undoAdminAgentLastAction,
  getAdminCopilotBriefingSummary,
  generateSellerProductCopy,
  getAdminAiBriefing,
} from '../controllers/aiController.js';
import { requireAdmin, requireAuth, requireSeller, optionalAuth } from '../middleware/auth.js';
import { createRequestRateLimit } from '../middleware/requestRateLimit.js';

const router = Router();
const customerAgentLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-agent',
  limit: 60,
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
  limit: 300,
  windowMs: 10 * 60 * 1000,
});
const adminSpeechLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-admin-speech',
  limit: 50,
  windowMs: 10 * 60 * 1000,
});
const agentSpeechLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-speech',
  limit: 20,
  windowMs: 10 * 60 * 1000,
});
const geminiAudioTranscriptionLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-transcription',
  limit: 60,
  windowMs: 10 * 60 * 1000,
});
const liveVoiceTokenLimit = createRequestRateLimit({
  keyScope: 'alpha-matx-live-token',
  limit: 12,
  windowMs: 10 * 60 * 1000,
});

router.post('/chat', optionalAuth, customerAgentLimit, chatWithAgent);
router.post('/chat/stream', optionalAuth, customerAgentLimit, chatWithAgentStream);
router.post('/live-token', optionalAuth, liveVoiceTokenLimit, createAgentLiveVoiceToken);
router.post('/speech', optionalAuth, agentSpeechLimit, generateAgentSpeech);
router.post('/transcribe', optionalAuth, geminiAudioTranscriptionLimit, transcribeAgentSpeech);
router.post('/correct-live-transcript', optionalAuth, geminiAudioTranscriptionLimit, correctLiveTranscriptScript);
router.get('/status', getAiRuntimeStatus);
router.get('/capabilities', getAgentCapabilities);
router.post('/seller/product-copy', requireAuth, requireSeller, sellerAgentLimit, generateSellerProductCopy);
router.post('/seller/product-check', requireAuth, requireSeller, sellerAgentLimit, checkSellerProduct);
router.post('/admin/briefing', requireAuth, requireAdmin, adminAgentLimit, getAdminAiBriefing);
router.get('/admin/pending-products', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminPendingSellerProducts);
router.get('/admin/pending-activity', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminPendingActivity);
router.get('/admin/context', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminCopilotContext);
router.get('/admin/briefing-summary', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminCopilotBriefingSummary);
router.post('/admin/speech', requireAuth, requireAdmin, adminSpeechLimit, generateAdminSpeech);
router.get('/admin/sellers/pending', requireAuth, requireAdmin, adminPendingRequestsLimit, getAdminSellerAccounts);
router.patch('/admin/sellers/:id/:status', requireAuth, requireAdmin, adminAgentLimit, updateAdminSellerApproval);
router.patch('/admin/products/:id/:status', requireAuth, requireAdmin, adminAgentLimit, updateAdminSellerProductApproval);
router.patch('/admin/orders/:id/confirm-payment', requireAuth, requireAdmin, adminAgentLimit, confirmAdminOrderPayment);
router.patch('/admin/orders/:id/status', requireAuth, requireAdmin, adminAgentLimit, updateAdminAgentOrderStatus);
router.post('/admin/orders/:id/payment-slip/check', requireAuth, requireAdmin, adminAgentLimit, checkAdminPaymentSlip);
router.post('/admin/payment-reminders/draft', requireAuth, requireAdmin, adminAgentLimit, draftAdminPaymentReminders);
router.post('/admin/complaints/:id/resolve', requireAuth, requireAdmin, adminAgentLimit, resolveAdminComplaint);
router.get('/admin/activity/daily', requireAuth, requireAdmin, adminAgentLimit, getAdminAgentDailySummary);
router.post('/admin/activity/undo', requireAuth, requireAdmin, adminAgentLimit, undoAdminAgentLastAction);

export default router;
