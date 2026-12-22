import bcrypt from 'bcryptjs';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import couponRoutes from './routes/couponRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import productRoutes from './routes/productRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import saleRoutes from './routes/saleRoutes.js';
import cookieConsentRoutes from './routes/cookieConsentRoutes.js';
import seoRoutes from './routes/seoRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import Product from './models/Product.js';
import User from './models/User.js';
import legacyProductCategories from './data/legacyProductCategories.js';
import seedProducts from './data/seedProducts.js';
import catalogProducts from './data/catalogProducts.js';
import departmentStarterProducts from './data/departmentStarterProducts.js';
import demoCatalogProducts from './data/demoCatalogProducts.js';
import connectDatabase from './config/database.js';
import { handleSafepayWebhook, releaseExpiredSafepayOrders } from './controllers/orderController.js';
import { uploadDirectory } from './middleware/imageUpload.js';

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) });

const allSeedProducts = [...seedProducts, ...catalogProducts, ...departmentStarterProducts, ...demoCatalogProducts];

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = new Set([allowedOrigin]);
app.disable('x-powered-by');
app.set('trust proxy', process.env.VERCEL ? 1 : false);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
}

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
}));
if (!process.env.VERCEL) {
  app.use('/uploads', express.static(uploadDirectory, { maxAge: '1d', immutable: true }));
}

const initializeStore = async () => {
  const catalogResult = await Product.bulkWrite(allSeedProducts.map((product) => ({
    updateOne: {
      filter: { slug: product.slug },
      update: { $setOnInsert: product },
      upsert: true,
    },
  })));
  if (catalogResult.upsertedCount) {
    console.log(`Added ${catalogResult.upsertedCount} new catalog products.`);
  }

  const departmentMigration = await Product.updateMany(
    { department: { $exists: false }, category: { $nin: legacyProductCategories } },
    { $set: { department: 'menswear' } },
  );
  if (departmentMigration.modifiedCount) {
    console.log(`Assigned the men's department to ${departmentMigration.modifiedCount} existing catalog products.`);
  }

  const archivedLegacyProducts = await Product.updateMany(
    { department: { $exists: false }, category: { $in: legacyProductCategories }, isActive: true },
    { $set: { isActive: false, isHotSale: false, saleDiscountPercent: 0, saleEndsAt: null } },
  );
  if (archivedLegacyProducts.modifiedCount) {
    console.log(`Removed ${archivedLegacyProducts.modifiedCount} legacy home and furniture products from the storefront.`);
  }

  const imageMigration = await Product.bulkWrite(allSeedProducts.map((product) => ({
    updateOne: {
      filter: {
        slug: product.slug,
        $or: [
          { catalogImageVersion: { $exists: false } },
          { catalogImageVersion: { $lt: product.catalogImageVersion } },
        ],
      },
      update: {
        $set: {
          imageUrl: product.imageUrl,
          catalogImageVersion: product.catalogImageVersion,
        },
      },
    },
  })));
  if (imageMigration.modifiedCount) {
    console.log(`Updated images for ${imageMigration.modifiedCount} existing seeded products.`);
  }

  await Product.updateMany(
    { approvalStatus: { $exists: false } },
    { $set: { approvalStatus: 'approved' } },
  );
  await Product.updateMany(
    { submittedAt: { $exists: false } },
    [{
      $set: {
        submittedAt: { $ifNull: ['$createdAt', new Date()] },
        isAdminProduct: {
          $ifNull: ['$isAdminProduct', { $eq: [{ $ifNull: ['$seller', null] }, null] }],
        },
        rejectionReason: { $ifNull: ['$rejectionReason', '$approvalNote'] },
      },
    }],
    { updatePipeline: true },
  );
  await Product.updateMany(
    { isAdminProduct: { $exists: false } },
    [{
      $set: {
        isAdminProduct: { $eq: [{ $ifNull: ['$seller', null] }, null] },
      },
    }],
    { updatePipeline: true },
  );
  await Product.updateMany(
    {
      approvalStatus: 'rejected',
      $or: [{ rejectionReason: { $exists: false } }, { rejectionReason: '' }],
    },
    [{
      $set: {
        rejectionReason: { $ifNull: ['$approvalNote', ''] },
      },
    }],
    { updatePipeline: true },
  );

  await Product.bulkWrite(allSeedProducts.map((product) => ({
    updateOne: {
      filter: { slug: product.slug, features: { $exists: false } },
      update: {
        $set: {
          features: product.features || [],
          uses: product.uses || [],
          material: product.material || '',
          dimensions: product.dimensions || '',
          careInstructions: product.careInstructions || '',
        },
      },
    },
  })));

  const sellerIds = await Product.distinct('seller', { seller: { $ne: null } });
  if (sellerIds.length) {
    await User.updateMany(
      { _id: { $in: sellerIds }, role: 'user' },
      { $set: { accountType: 'seller', accountCode: 3 } },
    );
  }
  await User.updateMany(
    { role: 'admin', accountCode: { $ne: 1 } },
    { $set: { accountCode: 1 } },
  );
  await User.updateMany(
    { role: 'user', accountType: 'seller', accountCode: { $ne: 3 } },
    { $set: { accountCode: 3 } },
  );
  await User.updateMany(
    { role: 'user', accountType: 'seller', sellerApprovalStatus: { $exists: false } },
    { $set: { sellerApprovalStatus: 'approved' } },
  );
  await User.updateMany(
    { role: 'user', accountType: { $ne: 'seller' }, accountCode: { $ne: 2 } },
    { $set: { accountType: 'customer', accountCode: 2 } },
  );

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) {
    console.warn('Admin account not seeded. Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env.');
    return;
  }
  if (!email || typeof password !== 'string' || password.length < 12) {
    throw new Error('Set both ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.');
  }

  const existingAdmin = await User.findOne({ email });
  if (existingAdmin) {
    if (existingAdmin.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a non-admin account. Assign its role to admin in MongoDB or choose another email.');
    }
    console.log('Configured administrator account already exists.');
    return;
  }

  await User.create({
    name: 'Store Administrator',
    email,
    password: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  console.log(`Created administrator account for ${email}.`);
};

let initializationPromise;
let databaseConnectionPromise;
let lastExpiredOrderCheck = 0;
let expiredOrderCheckPromise;

const releaseExpiredOrdersIfDue = async () => {
  if (Date.now() - lastExpiredOrderCheck < 60 * 1000) return;
  if (!expiredOrderCheckPromise) {
    expiredOrderCheckPromise = releaseExpiredSafepayOrders()
      .then(() => {
        lastExpiredOrderCheck = Date.now();
      })
      .finally(() => {
        expiredOrderCheckPromise = undefined;
      });
  }
  await expiredOrderCheckPromise;
};

const ensureStoreInitialized = async () => {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
        throw new Error('Set JWT_SECRET to a random secret of at least 32 characters in the deployment environment.');
      }

      await ensureDatabaseConnected();
      await initializeStore();
      await releaseExpiredSafepayOrders();
      lastExpiredOrderCheck = Date.now();
    })().catch((error) => {
      initializationPromise = undefined;
      throw error;
    });
  }

  await initializationPromise;
  if (process.env.VERCEL) await releaseExpiredOrdersIfDue();
};

const ensureDatabaseConnected = async () => {
  if (mongoose.connection.readyState === 1) return;
  if (mongoose.connection.readyState === 0) databaseConnectionPromise = undefined;

  if (!databaseConnectionPromise) {
    databaseConnectionPromise = connectDatabase().catch((error) => {
      databaseConnectionPromise = undefined;
      throw error;
    });
  }
  await databaseConnectionPromise;
};

app.use(async (_req, _res, next) => {
  const isPublicRead = _req.method === 'GET' && _req.path === '/api/health';
  if (isPublicRead) return next();
  const isAiRequest = _req.path.startsWith('/api/ai/');

  try {
    if (
      isAiRequest
      || (
        _req.method === 'GET'
        && (_req.path === '/api/settings/contact' || _req.path === '/api/products/categories')
      )
    ) {
      await ensureDatabaseConnected();
    } else {
      await ensureStoreInitialized();
    }
    next();
  } catch (error) {
    next(error);
  }
});

app.post('/api/payments/safepay/webhook', express.raw({ type: 'application/json' }), handleSafepayWebhook);
app.use('/api/auth', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  return next();
});
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Ecommerce API is running.',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/cookie-consent', cookieConsentRoutes);
app.use('/api/seo', seoRoutes);
app.use('/api/ai', aiRoutes);

app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` });
});

app.use((error, _req, res, _next) => {
  console.error('API request failed:', error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'The request body must be valid JSON.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'The request body is too large.' });
  }
  if (error.name === 'MulterError' || error.code === 'INVALID_IMAGE_TYPE' || error.code === 'INVALID_IMAGE_CONTENT') {
    const sizeLimit = process.env.VERCEL ? '4 MB' : '8 MB';
    return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? `Image must be ${sizeLimit} or smaller.` : error.message });
  }
  if (error.code === 'BLOB_STORAGE_NOT_CONFIGURED') {
    return res.status(503).json({ message: error.message });
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: 'The submitted data is invalid.' });
  }
  return res.status(500).json({ message: 'The server could not complete the request.' });
});

const startServer = async () => {
  await ensureStoreInitialized();
  if (process.env.VERCEL) return;

  const paymentExpiryInterval = setInterval(() => {
    releaseExpiredSafepayOrders().catch((error) => {
      console.error('Unable to release expired Safepay orders:', error);
    });
  }, 60 * 1000);
  paymentExpiryInterval.unref();
  app.listen(port, () => {
    console.log(`Ecommerce API is running at http://localhost:${port}`);
  });
};

if (!process.env.VERCEL) {
  startServer().catch((error) => {
    console.error('Unable to start Ecommerce API:', error);
    process.exitCode = 1;
  });
}

export default app;
