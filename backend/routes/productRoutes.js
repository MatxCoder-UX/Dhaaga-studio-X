import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  getAdminProducts,
  getProductCategories,
  getProductBySlug,
  getProducts,
  updateProduct,
  uploadProductImage,
} from '../controllers/productController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { persistUploadedImage, uploadImage, validateUploadedImage } from '../middleware/imageUpload.js';
import {
  createSellerProduct,
  getSellerDashboard,
  unpublishSellerProduct,
  updateSellerProduct,
  updateSellerProductVisibility,
} from '../controllers/sellerController.js';

const router = Router();

router.get('/categories', getProductCategories);
router.get('/', getProducts);
router.get('/seller/dashboard', requireAuth, getSellerDashboard);
router.post('/seller/image', requireAuth, uploadImage.single('image'), validateUploadedImage, persistUploadedImage, uploadProductImage);
router.post('/seller', requireAuth, createSellerProduct);
router.patch('/seller/:id', requireAuth, updateSellerProduct);
router.patch('/seller/:id/visibility', requireAuth, updateSellerProductVisibility);
router.delete('/seller/:id', requireAuth, unpublishSellerProduct);
router.get('/admin', requireAuth, requireAdmin, getAdminProducts);
router.post('/admin/image', requireAuth, requireAdmin, uploadImage.single('image'), validateUploadedImage, persistUploadedImage, uploadProductImage);
router.post('/admin', requireAuth, requireAdmin, createProduct);
router.patch('/admin/:id', requireAuth, requireAdmin, updateProduct);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteProduct);
router.get('/:slug', getProductBySlug);

export default router;
