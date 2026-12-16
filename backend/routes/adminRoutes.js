import { Router } from 'express';
import { getAdminOverview, getDailySalesReport, testAdminEmail } from '../controllers/adminController.js';
import {
  getAdminComplaints,
  getAdminComplaintCount,
  sendComplaintReply,
  updateComplaintStatus,
} from '../controllers/complaintController.js';
import {
  addSupplierPayment,
  createSupplierPurchase,
  getSupplierPurchases,
} from '../controllers/purchaseController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/overview', requireAuth, requireAdmin, getAdminOverview);
router.get('/sales/daily', requireAuth, requireAdmin, getDailySalesReport);
router.get('/purchases', requireAuth, requireAdmin, getSupplierPurchases);
router.post('/purchases', requireAuth, requireAdmin, createSupplierPurchase);
router.post('/purchases/:id/payments', requireAuth, requireAdmin, addSupplierPayment);
router.post('/email/test', requireAuth, requireAdmin, testAdminEmail);
router.get('/complaints', requireAuth, requireAdmin, getAdminComplaints);
router.get('/complaints/count', requireAuth, requireAdmin, getAdminComplaintCount);
router.patch('/complaints/:id/status', requireAuth, requireAdmin, updateComplaintStatus);
router.post('/complaints/:id/replies', requireAuth, requireAdmin, sendComplaintReply);

export default router;
