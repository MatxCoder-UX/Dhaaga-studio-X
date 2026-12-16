import Order from '../models/Order.js';
import Product from '../models/Product.js';
import StoreSettings from '../models/StoreSettings.js';
import User from '../models/User.js';
import { getEmailErrorMessage, isEmailConfigured, isReservedExampleEmailAddress, logEmailError, sendAdminTestEmail } from '../services/emailService.js';

const pakistanDateParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const parseReportDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) return null;
  return date;
};

const pakistanStartOfDay = (date) => new Date(date.getTime() - (5 * 60 * 60 * 1000));

export const getAdminOverview = async (_req, res, next) => {
  try {
    const [userCount, productCount, orderCount, revenueResult, users, orders] = await Promise.all([
      User.countDocuments({ role: 'user', isArchived: { $ne: true } }),
      Product.countDocuments({ isActive: true, approvalStatus: { $nin: ['pending', 'rejected'] } }),
      Order.countDocuments(),
      Order.aggregate([
        {
          $match: {
            status: { $ne: 'cancelled' },
            currency: 'PKR',
            $or: [
              { paymentStatus: 'paid' },
              { paymentMethod: 'cash_on_delivery', status: 'delivered' },
            ],
          },
        },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      User.find({ role: 'user', isArchived: { $ne: true } })
        .select('name email role lastLoginAt loginHistory createdAt')
        .sort({ lastLoginAt: -1, createdAt: -1 })
        .limit(8)
        .lean(),
      Order.find()
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    return res.status(200).json({
      stats: {
        users: userCount,
        products: productCount,
        orders: orderCount,
        revenue: revenueResult[0]?.total || 0,
      },
      recentUsers: users,
      recentOrders: orders,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDailySalesReport = async (req, res, next) => {
  try {
    const today = pakistanDateParts();
    const toDate = parseReportDate(req.query.to || today);
    const requestedFrom = req.query.from || pakistanDateParts(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
    const fromDate = parseReportDate(requestedFrom);
    if (!fromDate || !toDate || fromDate > toDate) {
      return res.status(400).json({ message: 'Choose a valid date range with the start on or before the end.' });
    }
    const dayCount = Math.round((toDate - fromDate) / 86400000) + 1;
    if (dayCount > 366) {
      return res.status(400).json({ message: 'Choose a date range of 366 days or less.' });
    }
    const startAt = pakistanStartOfDay(fromDate);
    const endExclusive = pakistanStartOfDay(new Date(toDate.getTime() + 86400000));
    const aggregates = await Order.aggregate([
      {
        $match: {
          createdAt: { $gte: startAt, $lt: endExclusive },
          status: { $ne: 'cancelled' },
          currency: 'PKR',
          $or: [
            { paymentStatus: 'paid' },
            { paymentMethod: 'cash_on_delivery', status: 'delivered' },
          ],
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Karachi' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    const salesByDate = new Map(aggregates.map((item) => [item._id, item]));
    const days = [];
    for (let offset = 0; offset < dayCount; offset += 1) {
      const current = new Date(fromDate.getTime() + offset * 86400000).toISOString().slice(0, 10);
      const item = salesByDate.get(current);
      days.push({
        date: current,
        revenue: item?.revenue || 0,
        orders: item?.orders || 0,
      });
    }
    return res.status(200).json({
      from: requestedFrom,
      to: req.query.to || today,
      currency: 'PKR',
      totalRevenue: days.reduce((sum, item) => sum + item.revenue, 0),
      totalOrders: days.reduce((sum, item) => sum + item.orders, 0),
      days,
      basis: 'Order date; paid orders and delivered cash-on-delivery orders only.',
    });
  } catch (error) {
    return next(error);
  }
};

export const testAdminEmail = async (req, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: 'Email is not configured. Check SMTP settings on the backend.' })
  }

  let contactEmail
  try {
    const settings = await StoreSettings.findOne({ key: 'contact' }).select('contactEmail').lean()
    contactEmail = settings?.contactEmail?.trim().toLowerCase()
  } catch (error) {
    logEmailError('Unable to load the store email recipient for the test message', error)
    return res.status(500).json({ message: 'Could not load the store contact email. Check backend logs.' })
  }
  const accountEmail = req.user?.email?.trim().toLowerCase()
  const email = contactEmail && !isReservedExampleEmailAddress(contactEmail)
    ? contactEmail
    : accountEmail
  if (!email) return res.status(400).json({ message: 'Add a real Contact email in store settings before sending a test.' })
  if (isReservedExampleEmailAddress(email)) {
    return res.status(400).json({
      message: 'The current recipient uses a reserved example address. Set a real Contact email in store settings first.',
    })
  }

  try {
    await sendAdminTestEmail(email)
    return res.status(200).json({ message: `Test email sent to ${email}. Check your inbox and spam folder.` })
  } catch (error) {
    logEmailError('Admin email test failed', error)
    return res.status(502).json({ message: getEmailErrorMessage(error) })
  }
}
