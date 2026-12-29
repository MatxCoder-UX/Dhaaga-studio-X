import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  getAdminProducts,
  getProductCategories,
  getProductBySlug,
  getProducts,
  getTrendingProducts,
  getTopSellingProducts,
  reviewSellerProduct,
  updateProduct,
  uploadProductImage,
} from '../controllers/productController.js';
import { requireAdmin, requireAuth, requireSeller } from '../middleware/auth.js';
import { persistUploadedImage, uploadImage, validateUploadedImage } from '../middleware/imageUpload.js';
import {
  createSellerProduct,
  getSellerDashboard,
  unpublishSellerProduct,
  updateSellerProduct,
  updateSellerProductVisibility,
} from '../controllers/sellerController.js';
import {
  createProductCategoryRequest,
  getAdminProductCategoryRequests,
  getSellerProductCategoryRequests,
  reviewProductCategoryRequest,
} from '../controllers/productCategoryController.js';
import {
  addSupplierPayment,
  createSupplierPurchase,
  getSupplierPurchases,
} from '../controllers/purchaseController.js';

const router = Router();

router.get('/categories', getProductCategories);
router.get('/trending', getTrendingProducts);
router.get('/top-selling', getTopSellingProducts);
router.get('/', getProducts);
router.get('/seller/dashboard', requireAuth, requireSeller, getSellerDashboard);
router.get('/seller/purchases', requireAuth, requireSeller, getSupplierPurchases);
router.post('/seller/purchases', requireAuth, requireSeller, createSupplierPurchase);
router.post('/seller/purchases/:id/payments', requireAuth, requireSeller, addSupplierPayment);
router.get('/seller/categories/requests', requireAuth, requireSeller, getSellerProductCategoryRequests);
router.post('/seller/categories/requests', requireAuth, requireSeller, createProductCategoryRequest);
router.post('/seller/image', requireAuth, requireSeller, uploadImage.single('image'), validateUploadedImage, persistUploadedImage, uploadProductImage);
router.post('/seller', requireAuth, requireSeller, createSellerProduct);
router.patch('/seller/:id', requireAuth, requireSeller, updateSellerProduct);
router.patch('/seller/:id/visibility', requireAuth, requireSeller, updateSellerProductVisibility);
router.delete('/seller/:id', requireAuth, requireSeller, unpublishSellerProduct);
router.get('/admin', requireAuth, requireAdmin, getAdminProducts);
router.get('/admin/categories/requests', requireAuth, requireAdmin, getAdminProductCategoryRequests);
router.patch('/admin/categories/requests/:id', requireAuth, requireAdmin, reviewProductCategoryRequest);
router.post('/admin/image', requireAuth, requireAdmin, uploadImage.single('image'), validateUploadedImage, persistUploadedImage, uploadProductImage);
router.post('/admin', requireAuth, requireAdmin, createProduct);
router.patch('/admin/:id/approval', requireAuth, requireAdmin, reviewSellerProduct);
router.patch('/admin/:id', requireAuth, requireAdmin, updateProduct);
router.delete('/admin/:id', requireAuth, requireAdmin, deleteProduct);
router.get('/:slug', getProductBySlug);

export default router;
