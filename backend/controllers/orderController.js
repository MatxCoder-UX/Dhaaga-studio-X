import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import StoreSettings from '../models/StoreSettings.js';
import User from '../models/User.js';
import { calculateCouponDiscount, findUsableCoupon } from '../services/couponService.js';
import { parseOrderItems, resolveOrderItemColor, resolveOrderItemSize } from '../services/orderItemOptions.js';
import { getEmailErrorMessage, isEmailConfigured, isReservedExampleEmailAddress, logEmailError, sendAdminOrderEmail, sendCustomerOrderEmail, sendCustomerOrderConfirmationEmail, sendCustomerPaymentReceivedEmail, sendCustomerOrderShippedEmail, sendCustomerOrderDeliveredEmail } from '../services/emailService.js';
import { createOrderEmailActionToken, verifyOrderEmailActionToken } from '../services/orderEmailActionToken.js';
import { getProductPrice } from '../services/productPricing.js';
import {
  createSafepayCheckoutSession,
  getSafepayCheckoutErrorMessage,
  getSafepayClient,
  isSafepayConfigured,
  toSafepayMinorUnits,
  verifySafepayWebhookSignature,
} from '../services/safepayService.js';
import { recordUserActivity } from '../services/userActivityService.js';
import { createSellerSettlementSnapshots } from '../services/marketplaceService.js';
import { scheduleOrderAudit } from '../services/orderAuditor.js';
import { verifyPaymentSlipImage } from '../services/geminiService.js';

const releaseStock = async (reservedItems) => {
  await Promise.all(
    reservedItems.map(({ productId, quantity }) =>
      Product.updateOne({ _id: productId }, { $inc: { stock: quantity } })),
  );
};

const getSafepayMetadataValue = (metadata, key) => {
  const value = metadata?.[key];
  if (typeof value === 'string') return value;
  return typeof value?.value === 'string' ? value.value : '';
};

const markLateSafepayPayment = async (order, trackerId) => {
  console.error(`Safepay reported a late payment for cancelled order ${order.orderNumber}; review for refund.`);
  const paidOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentMethod: 'safepay',
      safepayTrackerId: trackerId,
      paymentStatus: { $in: ['pending', 'failed'] },
    },
    { $set: { paymentStatus: 'paid', paymentReference: trackerId } },
    { new: true },
  );
  return paidOrder || order;
};

const settleSafepayPayment = async ({ orderId, trackerId, state, amount, currency }) => {
  if (!mongoose.isValidObjectId(orderId)) return { order: null, emailNotifications: null };
  const existingOrder = await Order.findById(orderId);
  if (!existingOrder
    || existingOrder.paymentMethod !== 'safepay'
    || existingOrder.safepayTrackerId !== trackerId
    || state !== 'TRACKER_ENDED'
    || Number(amount) !== toSafepayMinorUnits(existingOrder.total)
    || String(currency || '').toUpperCase() !== existingOrder.currency) {
    console.error(`Safepay payment tracker ${trackerId} did not match its stored order.`);
    return { order: null, emailNotifications: null };
  }
  if (existingOrder.paymentStatus === 'paid') {
    return { order: existingOrder, emailNotifications: null };
  }

  if (existingOrder.paymentStatus !== 'pending' || existingOrder.status === 'cancelled') {
    return {
      order: await markLateSafepayPayment(existingOrder, trackerId),
      emailNotifications: null,
    };
  }

  const order = await Order.findOneAndUpdate(
    {
      _id: existingOrder._id,
      paymentMethod: 'safepay',
      safepayTrackerId: trackerId,
      paymentStatus: 'pending',
      status: { $ne: 'cancelled' },
    },
    {
      $set: {
        paymentStatus: 'paid',
        paymentReference: trackerId,
        paymentExpiresAt: null,
      },
    },
    { new: true },
  );
  if (!order) {
    const latestOrder = await Order.findById(existingOrder._id);
    if (latestOrder?.paymentStatus === 'paid') {
      return { order: latestOrder, emailNotifications: null };
    }
    if (latestOrder && (latestOrder.paymentStatus !== 'pending' || latestOrder.status === 'cancelled')) {
      return {
        order: await markLateSafepayPayment(latestOrder, trackerId),
        emailNotifications: null,
      };
    }
    return { order: latestOrder, emailNotifications: null };
  }

  const customer = await User.findById(order.user).select('email').lean();
  const emailNotifications = await notifyOrderRecipients(order, customer?.email || '');
  const paymentRecipient = emailNotifications.customerRecipient;
  if (!paymentRecipient) {
    emailNotifications.paymentReceivedSent = false;
    emailNotifications.paymentReceivedError = emailNotifications.customerError || 'Customer email address not found.';
  } else {
    try {
      await sendCustomerPaymentReceivedEmail({ order, customerEmail: paymentRecipient });
      emailNotifications.paymentReceivedSent = true;
      emailNotifications.paymentReceivedRecipient = paymentRecipient;
    } catch (error) {
      logEmailError(`Safepay payment confirmation email failed for ${order.orderNumber}`, error);
      emailNotifications.paymentReceivedSent = false;
      emailNotifications.paymentReceivedError = getEmailErrorMessage(error);
    }
  }
  return { order, emailNotifications };
};

const createOrderActionUrl = (orderId, adminId, status) => {
  const token = createOrderEmailActionToken({ orderId, adminId, status });
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  const actionUrl = new URL('/order-email-action', clientUrl);
  actionUrl.searchParams.set('token', token);
  actionUrl.searchParams.set('action', status);
  return actionUrl.toString();
};

const getOrderAdminRecipients = async () => {
  const [admins, settings] = await Promise.all([
    User.find({ role: 'admin', isActive: true, isArchived: { $ne: true } })
      .select('email')
      .lean(),
    StoreSettings.findOne({ key: 'contact' }).select('contactEmail').lean(),
  ])
  const recipients = new Map()
  admins.forEach(({ _id, email }) => {
    const normalizedEmail = email?.trim().toLowerCase()
    if (normalizedEmail && !isReservedExampleEmailAddress(normalizedEmail)) {
      recipients.set(normalizedEmail, { email: normalizedEmail, adminId: _id })
    }
  })

  const contactEmail = settings?.contactEmail?.trim().toLowerCase()
  if (contactEmail && !isReservedExampleEmailAddress(contactEmail)) {
    const matchingAdmin = admins.find(({ email }) => email?.trim().toLowerCase() === contactEmail)
    recipients.set(contactEmail, { email: contactEmail, adminId: matchingAdmin?._id || null })
  }
  return [...recipients.values()]
}

const notifyOrderRecipients = async (order, customerEmail) => {
  const result = { customerSent: false, adminSent: false }
  if (!isEmailConfigured()) {
    console.warn(`Order ${order.orderNumber} email notifications skipped: SMTP is not configured.`)
    return { ...result, customerError: 'Email is not configured on the backend.' }
  }

  const normalizedCustomerEmail = customerEmail?.trim().toLowerCase()
  if (!normalizedCustomerEmail) {
    result.customerError = 'Your account does not have an email address for order receipts.'
  } else if (isReservedExampleEmailAddress(normalizedCustomerEmail)) {
    result.customerError = 'Your account email uses a reserved example address. Update it to a real inbox to receive order emails.'
  } else {
    const customerEmailResult = await Promise.allSettled([
      sendCustomerOrderEmail({ order, customerEmail: normalizedCustomerEmail }),
    ])
    result.customerSent = customerEmailResult[0].status === 'fulfilled'
    result.customerRecipient = normalizedCustomerEmail
    if (!result.customerSent) {
      logEmailError(`Customer order email failed for ${order.orderNumber}`, customerEmailResult[0].reason)
      result.customerError = getEmailErrorMessage(customerEmailResult[0].reason)
    }
  }

  let adminRecipients
  try {
    adminRecipients = await getOrderAdminRecipients()
  } catch (error) {
    logEmailError(`Unable to find order notification recipients for ${order.orderNumber}`, error)
    result.adminError = 'Could not load administrator email recipients. Check backend logs.'
    return result
  }

  if (!adminRecipients.length) {
    console.error(`No deliverable administrator email is available for order ${order.orderNumber}.`)
    result.adminError = 'Set a real Contact email in store settings or update the administrator account email.'
    return result
  }

  const adminEmailResults = await Promise.allSettled(adminRecipients.map(async ({ adminId, email }) =>
    sendAdminOrderEmail({
      order,
      customerEmail: normalizedCustomerEmail || customerEmail,
      adminEmail: email,
      actionUrl: adminId ? createOrderActionUrl(order._id, adminId, 'confirmed') : undefined,
    })))
  result.adminSent = adminEmailResults.some((emailResult) => emailResult.status === 'fulfilled')
  adminEmailResults.forEach((emailResult) => {
    if (emailResult.status === 'rejected') {
      logEmailError(`Administrator order email failed for ${order.orderNumber}`, emailResult.reason)
    }
  })
  if (!result.adminSent) {
    result.adminError = getEmailErrorMessage(adminEmailResults.find((emailResult) => emailResult.status === 'rejected')?.reason)
  }
  return result
}

export const uploadPaymentSlip = async (req, res, next) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a payment slip image.' });
  const paymentSlipUrl = req.file.url || `/uploads/${req.file.filename}`;
  try {
    const analysis = await verifyPaymentSlipImage({
      imageUrl: paymentSlipUrl,
      expectedAmount: req.body?.expectedAmount || '',
      expectedReference: req.body?.expectedReference || '',
    }).catch((error) => ({
      status: 'failed',
      summary: error?.message || 'Payment slip could not be verified.',
    }));
    return res.status(201).json({
      message: 'Payment slip uploaded.',
      paymentSlipUrl,
      slipReview: analysis,
    });
  } catch (error) {
    return next(error);
  }
};

const schedulePaymentSlipReview = (orderId) => {
  queueMicrotask(async () => {
    try {
      const order = await Order.findById(orderId).select('paymentSlipUrl total paymentReference').lean();
      if (!order?.paymentSlipUrl) return;
      const analysis = await verifyPaymentSlipImage({
        imageUrl: order.paymentSlipUrl,
        expectedAmount: order.total,
        expectedReference: order.paymentReference,
      });
      const matchAmount = Boolean(analysis.matchAmount);
      const matchReference = Boolean(analysis.matchReference);
      await Order.updateOne(
        { _id: orderId },
        {
          $set: {
            paymentSlipReview: {
              status: matchAmount && matchReference ? 'verified' : 'review_needed',
              amountText: typeof analysis.amountText === 'string' ? analysis.amountText.slice(0, 80) : '',
              referenceText: typeof analysis.referenceText === 'string' ? analysis.referenceText.slice(0, 80) : '',
              matchAmount,
              matchReference,
              confidence: Math.min(1, Math.max(0, Number(analysis.confidence) || 0)),
              summary: typeof analysis.summary === 'string' ? analysis.summary.slice(0, 700) : '',
              reviewedAt: new Date(),
            },
          },
        },
      );
    } catch (error) {
      await Order.updateOne(
        { _id: orderId },
        {
          $set: {
            paymentSlipReview: {
              status: 'failed',
              summary: 'Gemini could not verify the payment slip. Admin review is required.',
              reviewedAt: new Date(),
            },
          },
        },
      ).catch(() => {});
      console.error('Payment slip vision review failed:', error?.message || error);
    }
  });
};

export const placeOrder = async (req, res, next) => {
  const reservedItems = [];
  let safepayRequested = false;
  let createdOrder = null;
  let safepayCheckoutError = null;

  try {
    const body = req.body || {};
    const shippingAddress = body.shippingAddress || {};
    const { fullName, phone, address, city, postalCode } = shippingAddress;
    if (![fullName, phone, address, city, postalCode].every((value) => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ message: 'Complete your name, phone, delivery address, city, and postal code.' });
    }
    if (postalCode.trim().length > 20) {
      return res.status(400).json({ message: 'Enter a postal code up to 20 characters.' });
    }
    const paymentMethod = typeof body.paymentMethod === 'string'
      ? body.paymentMethod
      : 'cash_on_delivery';
    const transferPaymentMethods = ['easypaisa_transfer', 'jazzcash_transfer', 'bank_transfer'];
    safepayRequested = paymentMethod === 'safepay';
    if (!['cash_on_delivery', ...transferPaymentMethods, 'safepay'].includes(paymentMethod)) {
      return res.status(400).json({ message: 'Choose a supported payment method.' });
    }
    if (safepayRequested && !isSafepayConfigured()) {
      return res.status(503).json({ message: 'Safepay card payments are not configured yet.' });
    }
    const paymentReference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
    const paymentSlipUrl = typeof body.paymentSlipUrl === 'string'
      ? body.paymentSlipUrl.trim().slice(0, 1_000_000)
      : '';
    if (transferPaymentMethods.includes(paymentMethod) && (!paymentReference || paymentReference.length > 80)) {
      return res.status(400).json({ message: 'Enter a valid payment transaction reference.' });
    }
    if (transferPaymentMethods.includes(paymentMethod)) {
      const settings = await StoreSettings.findOne({ key: 'contact' })
        .select('easypaisaAccountNumber jazzcashAccountNumber bankAccountNumber')
        .lean();
      const configuredAccounts = {
        easypaisa_transfer: settings?.easypaisaAccountNumber,
        jazzcash_transfer: settings?.jazzcashAccountNumber,
        bank_transfer: settings?.bankAccountNumber,
      };
      if (!configuredAccounts[paymentMethod]) {
        return res.status(400).json({ message: 'This payment method is not configured by the store.' });
      }
    }

    const parsedItems = parseOrderItems(body);
    if (parsedItems.error) return res.status(400).json({ message: parsedItems.error });
    if (body.couponCode != null && typeof body.couponCode !== 'string') {
      return res.status(400).json({ message: 'Enter a valid coupon code.' });
    }

    const productIds = [...new Set(parsedItems.value.map(({ productId }) => productId))];
    let appliedCoupon = null;
    if (typeof body.couponCode === 'string' && body.couponCode.trim()) {
      const couponResult = await findUsableCoupon(body.couponCode, new Date(), productIds);
      if (couponResult.error) return res.status(400).json({ message: couponResult.error });
      appliedCoupon = couponResult.coupon;
    }

    const products = await Product.find({
      _id: { $in: productIds },
      isActive: true,
      approvalStatus: 'approved',
    });
    if (products.length !== productIds.length) {
      return res.status(409).json({ message: 'One or more selected products are no longer available.' });
    }
    const productById = new Map(products.map((product) => [product._id.toString(), product]));
    const pricingTime = Date.now();

    const requestedQuantities = new Map();
    const orderLines = [];
    for (const item of parsedItems.value) {
      const product = productById.get(item.productId);
      const colorResult = resolveOrderItemColor(product, item.colorName);
      if (colorResult.error) return res.status(400).json({ message: colorResult.error });
      const sizeResult = resolveOrderItemSize(product, item.sizeName);
      if (sizeResult.error) return res.status(400).json({ message: sizeResult.error });
      requestedQuantities.set(item.productId, (requestedQuantities.get(item.productId) || 0) + item.quantity);
      orderLines.push({ ...item, color: colorResult.color, size: sizeResult.size });
    }
    for (const [productId, quantity] of requestedQuantities) {
      const product = productById.get(productId);
      if (product.stock < quantity) {
        return res.status(409).json({ message: `${product.name} does not have enough stock for the selected options.` });
      }
    }

    const orderItems = orderLines.map(({ productId, quantity, color, size }) => {
      const product = productById.get(productId);
      return {
        product: product._id,
        name: product.name,
        imageUrl: product.imageUrl,
        price: getProductPrice(product, pricingTime),
        quantity,
        seller: product.seller || null,
        fulfillmentStatus: 'pending',
        color,
        size,
      };
    });

    for (const item of orderLines) {
      const product = await Product.findOneAndUpdate(
        {
          _id: item.productId,
          isActive: true,
          approvalStatus: 'approved',
          stock: { $gte: item.quantity },
        },
        { $inc: { stock: -item.quantity } },
        { new: true },
      );
      if (!product) {
        await releaseStock(reservedItems);
        return res.status(409).json({ message: `${productById.get(item.productId).name} just sold out for the selected options.` });
      }
      reservedItems.push(item);
    }

    const subtotal = Math.round(
      orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100,
    ) / 100;
    const couponProductIds = appliedCoupon?.productIds || [];
    const couponSubtotal = couponProductIds.length
      ? orderItems
        .filter((item) => couponProductIds.some((productId) => productId.toString() === item.product.toString()))
        .reduce((sum, item) => sum + item.price * item.quantity, 0)
      : subtotal;
    const couponDiscount = appliedCoupon
      ? calculateCouponDiscount(couponSubtotal, appliedCoupon.discountPercent)
      : 0;
    const sellerSettlements = createSellerSettlementSnapshots(orderItems, {
      couponProductIds,
      couponDiscount,
    });
    const shippingFee = subtotal >= 15000 ? 0 : 250;
    const total = Math.max(0, subtotal - couponDiscount) + shippingFee;
    const order = await Order.create({
      orderNumber: `DS-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`,
      user: req.user._id,
      items: orderItems,
      sellerSettlements,
      shippingAddress: {
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        postalCode: postalCode.trim(),
      },
      subtotal,
      currency: 'PKR',
      couponCode: appliedCoupon?.code || '',
      couponDiscountPercent: appliedCoupon?.discountPercent || 0,
      couponDiscount,
      shippingFee,
      total,
      paymentMethod,
      paymentStatus: paymentMethod === 'cash_on_delivery' ? 'unpaid' : 'pending',
      paymentReference: transferPaymentMethods.includes(paymentMethod) ? paymentReference : '',
      paymentSlipUrl,
    });
    createdOrder = order;
    scheduleOrderAudit(order._id);
    if (paymentSlipUrl) schedulePaymentSlipReview(order._id);
    try {
      await recordUserActivity(req.user._id, 'order_placed', order.orderNumber);
    } catch (activityError) {
      console.error(`Unable to record account activity for order ${order.orderNumber}:`, activityError);
    }

    if (safepayRequested) {
      let checkoutSession;
      try {
        checkoutSession = await createSafepayCheckoutSession({ order });
      } catch (error) {
        safepayCheckoutError = error;
        throw error;
      }
      const { trackerId, checkoutUrl } = checkoutSession;
      const updatedOrder = await Order.findOneAndUpdate(
        { _id: order._id, paymentMethod: 'safepay', paymentStatus: 'pending' },
        {
          $set: {
            safepayTrackerId: trackerId,
            paymentExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          },
        },
        { new: true },
      );
      if (!updatedOrder) throw new Error('Safepay checkout could not be connected to the saved order.');
      return res.status(201).json({
        message: 'Continue to Safepay to complete your card payment.',
        order: updatedOrder,
        checkoutUrl,
      });
    }

    const emailNotifications = await notifyOrderRecipients(order, req.user.email)
    return res.status(201).json({
      message: 'Your order has been placed.',
      order,
      emailNotifications,
    });
  } catch (error) {
    let itemsToRelease = reservedItems;
    if (safepayRequested && createdOrder) {
      try {
        const rolledBackOrder = await Order.findOneAndDelete({
          _id: createdOrder._id,
          paymentMethod: 'safepay',
          paymentStatus: 'pending',
        });
        if (rolledBackOrder) {
          itemsToRelease = rolledBackOrder.items.map(({ product, quantity }) => ({
            productId: product,
            quantity,
          }));
        } else if (await Order.exists({ _id: createdOrder._id })) {
          itemsToRelease = [];
        }
      } catch (rollbackError) {
        console.error(`Unable to roll back Safepay order ${createdOrder.orderNumber}:`, rollbackError);
        itemsToRelease = [];
      }
    }
    if (itemsToRelease.length) {
      try {
        await releaseStock(itemsToRelease);
      } catch (rollbackError) {
        console.error('Unable to restore reserved product stock:', rollbackError);
      }
    }
    if (safepayCheckoutError) {
      console.error('Safepay checkout session could not be created:', {
        type: safepayCheckoutError.type || safepayCheckoutError.name || 'UnknownError',
        status: safepayCheckoutError.status || null,
        code: safepayCheckoutError.code || null,
      });
      return res.status(safepayCheckoutError.code === 'SAFEPAY_NOT_CONFIGURED' ? 503 : 502).json({
        message: getSafepayCheckoutErrorMessage(safepayCheckoutError),
      });
    }
    return next(error);
  }
};

const expireSafepayOrder = async (orderId, trackerId, now = new Date()) => {
  const filter = {
    _id: orderId,
    paymentMethod: 'safepay',
    paymentStatus: { $in: ['pending', 'failed'] },
    status: { $in: ['pending', 'cancelled'] },
    paymentStockReleasedAt: null,
  };
  if (trackerId) filter.safepayTrackerId = trackerId;

  const expiredOrder = await Order.findOneAndUpdate(
    filter,
    {
      $set: {
        paymentStatus: 'failed',
        status: 'cancelled',
        paymentStockReleasedAt: now,
      },
    },
    { new: false },
  );
  if (!expiredOrder) return null;

  try {
    await releaseStock(expiredOrder.items.map(({ product, quantity }) => ({
      productId: product,
      quantity,
    })));
  } catch (error) {
    await Order.updateOne(
      { _id: expiredOrder._id, paymentStockReleasedAt: now },
      { $set: { paymentStockReleasedAt: null } },
    );
    throw error;
  }
  return Order.findOneAndUpdate(
    { _id: expiredOrder._id, paymentStockReleasedAt: now },
    { $set: { paymentExpiresAt: null } },
    { new: true },
  );
};

export const releaseExpiredSafepayOrders = async (now = new Date()) => {
  const expiredOrders = await Order.find({
    paymentMethod: 'safepay',
    paymentStockReleasedAt: null,
    $or: [
      { paymentStatus: 'pending', paymentExpiresAt: { $lte: now } },
      { paymentStatus: 'failed', status: 'cancelled' },
    ],
  }).select('_id safepayTrackerId');

  for (const order of expiredOrders) {
    await expireSafepayOrder(order._id, order.safepayTrackerId, now);
  }
};

export const verifySafepayPayment = async (req, res, next) => {
  try {
    const trackerId = typeof req.query.tracker === 'string' ? req.query.tracker : '';
    if (!/^track_[A-Za-z0-9-]{8,100}$/.test(trackerId)) {
      return res.status(400).json({ message: 'A valid Safepay payment tracker is required.' });
    }
    if (!isSafepayConfigured()) {
      return res.status(503).json({ message: 'Safepay card payments are not configured yet.' });
    }

    const existingOrder = await Order.findOne({
      user: req.user._id,
      paymentMethod: 'safepay',
      safepayTrackerId: trackerId,
    });
    if (!existingOrder) {
      return res.status(404).json({ message: 'The Safepay payment order could not be found.' });
    }

    const response = await getSafepayClient().reporter.payments.fetch(trackerId);
    const tracker = response?.data?.tracker;
    const metadataOrderId = getSafepayMetadataValue(tracker?.metadata, 'order_id');
    const purchaseTotal = tracker?.purchase_totals?.quote_amount;
    if (tracker?.token !== trackerId || metadataOrderId !== existingOrder._id.toString()) {
      return res.status(404).json({ message: 'The Safepay payment order could not be found.' });
    }

    if (tracker.state === 'TRACKER_ENDED') {
      const result = await settleSafepayPayment({
        orderId: metadataOrderId,
        trackerId,
        state: tracker.state,
        amount: purchaseTotal?.amount,
        currency: purchaseTotal?.currency,
      });
      return res.status(200).json({
        order: result.order || existingOrder,
        emailNotifications: result.emailNotifications,
        paymentState: tracker.state,
      });
    }

    if (tracker.state === 'TRACKER_CANCELLED' || tracker.state === 'TRACKER_EXPIRED') {
      const order = await expireSafepayOrder(existingOrder._id, trackerId);
      return res.status(200).json({ order: order || existingOrder, paymentState: tracker.state });
    }

    return res.status(200).json({ order: existingOrder, paymentState: tracker.state });
  } catch (error) {
    return next(error);
  }
};

export const handleSafepayWebhook = async (req, res, next) => {
  if (!isSafepayConfigured()) {
    return res.status(503).send('Safepay webhook is not configured.');
  }
  const signature = req.headers['x-sfpy-signature'];
  const webhookSecret = process.env.SAFEPAY_WEBHOOK_SECRET?.trim();
  if (!verifySafepayWebhookSignature(req.body, signature, webhookSecret)) {
    console.warn('Rejected Safepay webhook with an invalid signature.');
    return res.status(400).send('Webhook signature verification failed.');
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).send('Webhook payload is not valid JSON.');
  }
  if (event.merchant_api_key !== process.env.SAFEPAY_API_KEY?.trim()) {
    console.warn('Rejected Safepay webhook for an unexpected merchant API key.');
    return res.status(400).send('Webhook merchant key does not match.');
  }

  try {
    if (event.type === 'payment.succeeded') {
      const payment = event.data || {};
      const orderId = getSafepayMetadataValue(payment.metadata, 'order_id');
      const result = await settleSafepayPayment({
        orderId,
        trackerId: payment.tracker,
        state: payment.state,
        amount: payment.amount,
        currency: payment.currency,
      });
      if (!result.order) return res.status(400).send('Webhook payment does not match an order.');
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    return next(error);
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .select('-deliveredEmailSentAt -deliveredEmailError -safepayTrackerId -paymentExpiresAt -paymentStockReleasedAt')
      .sort({ createdAt: -1 })
      .lean();
    const customerOrders = orders.map((order) => ({
      ...order,
      items: order.items.map(({ seller: _seller, ...item }) => item),
    }));
    return res.status(200).json(customerOrders);
  } catch (error) {
    return next(error);
  }
};

export const getAdminOrders = async (req, res, next) => {
  try {
    const orderNumber = typeof req.query.orderNumber === 'string'
      ? req.query.orderNumber.trim().toUpperCase()
      : ''
    const orders = await Order.find(orderNumber ? { orderNumber } : {})
      .select('-safepayTrackerId -paymentExpiresAt -paymentStockReleasedAt')
      .populate('user', 'name email accountType accountCode')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json(orders);
  } catch (error) {
    return next(error);
  }
};

const allowedTransitions = {
  pending: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const getOrderStatusMessage = (status, emailNotification) => (
  emailNotification?.sent
    ? `Order status updated and ${emailNotification.type === 'order_shipped' ? 'shipped' : emailNotification.type === 'order_delivered' ? 'delivered' : 'confirmation'} email sent to ${emailNotification.recipient}.`
    : emailNotification?.sent === false
      ? `Order status updated, but email failed: ${emailNotification.error}`
      : 'Order status updated.'
)

const notifyDeliveredCustomer = async (order) => {
  if (!isEmailConfigured()) {
    await Order.updateOne(
      { _id: order._id },
      { $set: { deliveredEmailError: 'Email is not configured.' } },
    )
    return { sent: false, type: 'order_delivered', error: 'Email is not configured on the backend.' }
  }

  const customer = await User.findById(order.user).select('email').lean()
  if (!customer?.email) {
    await Order.updateOne(
      { _id: order._id },
      { $set: { deliveredEmailError: 'Customer email address not found.' } },
    )
    return { sent: false, type: 'order_delivered', error: 'Customer email address not found.' }
  }

  try {
    await sendCustomerOrderDeliveredEmail({ order, customerEmail: customer.email })
  } catch (error) {
    logEmailError(`Order delivered email failed for ${order.orderNumber}`, error)
    const message = getEmailErrorMessage(error)
    await Order.updateOne(
      { _id: order._id },
      { $set: { deliveredEmailError: message } },
    )
    return { sent: false, type: 'order_delivered', error: message }
  }

  await Order.updateOne(
    { _id: order._id },
    { $set: { deliveredEmailSentAt: new Date(), deliveredEmailError: '' } },
  )
  return { sent: true, type: 'order_delivered', recipient: customer.email }
}

const transitionOrderStatus = async (orderId, status) => {
  const currentOrder = await Order.findById(orderId)
  if (!currentOrder) return { statusCode: 404, message: 'Order not found.' }
  if (!allowedTransitions[currentOrder.status].includes(status)) {
    return { statusCode: 409, message: `Order cannot move from ${currentOrder.status} to ${status}.` }
  }

  const order = await Order.findOneAndUpdate(
    { _id: currentOrder._id, status: currentOrder.status },
    { status },
    { new: true, runValidators: true },
  )
  if (!order) return { statusCode: 409, message: 'Order status changed. Refresh and try again.' }

  if (status === 'cancelled') {
    await Promise.all(
      order.items.map((item) =>
        Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } })),
    )
  }

  let emailNotification = null
  let customerEmail = ''
  if (status === 'confirmed' || status === 'shipped') {
    const type = status === 'confirmed' ? 'order_confirmed' : 'order_shipped'
    if (!isEmailConfigured()) {
      emailNotification = { sent: false, type, error: 'Email is not configured on the backend.' }
    } else {
      const customer = await User.findById(order.user).select('email').lean()
      customerEmail = customer?.email || ''
      if (customerEmail) {
        try {
          if (status === 'confirmed') {
            await sendCustomerOrderConfirmationEmail({ order, customerEmail })
          } else {
            await sendCustomerOrderShippedEmail({ order, customerEmail })
          }
          emailNotification = { sent: true, type, recipient: customerEmail }
        } catch (error) {
          logEmailError(`${status === 'confirmed' ? 'Order confirmation' : 'Order shipped'} email failed for ${order.orderNumber}`, error)
          emailNotification = { sent: false, type, error: getEmailErrorMessage(error) }
        }
      } else {
        emailNotification = { sent: false, type, error: 'Customer email address not found.' }
      }
    }
  }
  if (status === 'delivered') {
    emailNotification = await notifyDeliveredCustomer(order)
  }

  return { order, emailNotification }
}

export const updateOrderStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid order ID.' });
    }
    const { status } = req.body || {};
    if (!['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Choose a valid order status.' });
    }

    const result = await transitionOrderStatus(req.params.id, status)
    if (result.statusCode) return res.status(result.statusCode).json({ message: result.message })
    return res.status(200).json({
      message: getOrderStatusMessage(status, result.emailNotification),
      order: result.order,
      emailNotification: result.emailNotification,
    })
  } catch (error) {
    return next(error);
  }
};

export const applyOrderStatusFromEmail = async (req, res, next) => {
  let action
  try {
    action = verifyOrderEmailActionToken(req.body?.token)
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(400).json({ message: 'This order action link is invalid or has expired.' })
    }
    return next(error)
  }

  try {
    if (!mongoose.isValidObjectId(action.orderId) || !mongoose.isValidObjectId(action.adminId)) {
      return res.status(400).json({ message: 'This order action link is invalid.' })
    }
    const admin = await User.findById(action.adminId).select('role isActive isArchived').lean()
    if (!admin || admin.role !== 'admin' || !admin.isActive || admin.isArchived) {
      return res.status(403).json({ message: 'This administrator account is no longer active.' })
    }

    const result = await transitionOrderStatus(action.orderId, action.status)
    if (result.statusCode) return res.status(result.statusCode).json({ message: result.message })
    return res.status(200).json({
      message: getOrderStatusMessage(action.status, result.emailNotification),
      orderNumber: result.order.orderNumber,
      status: result.order.status,
      emailNotification: result.emailNotification,
    })
  } catch (error) {
    return next(error)
  }
}

export const updateOrderPaymentStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid order ID.' });
    }
    const { paymentStatus } = req.body || {};
    if (!['unpaid', 'pending', 'paid', 'failed'].includes(paymentStatus)) {
      return res.status(400).json({ message: 'Choose a valid payment status.' });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { paymentStatus },
      { new: true, runValidators: true },
    );
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    let emailNotification = null
    if (paymentStatus === 'paid') {
      if (!isEmailConfigured()) {
        emailNotification = { sent: false, type: 'payment_received', error: 'Email is not configured on the backend.' }
      } else {
        const customer = await User.findById(order.user).select('email').lean()
        if (customer?.email) {
          try {
            await sendCustomerPaymentReceivedEmail({ order, customerEmail: customer.email })
            emailNotification = { sent: true, type: 'payment_received', recipient: customer.email }
          } catch (error) {
            logEmailError(`Payment confirmation email failed for ${order.orderNumber}`, error)
            emailNotification = { sent: false, type: 'payment_received', error: getEmailErrorMessage(error) }
          }
        } else {
          emailNotification = { sent: false, type: 'payment_received', error: 'Customer email address not found.' }
        }
      }
    }
    return res.status(200).json({
      message: emailNotification?.sent
        ? `Payment status updated and confirmation email sent to ${emailNotification.recipient}.`
        : emailNotification?.sent === false
          ? `Payment status updated, but email failed: ${emailNotification.error}`
          : 'Payment status updated.',
      order,
      emailNotification,
    });
  } catch (error) {
    return next(error);
  }
};
