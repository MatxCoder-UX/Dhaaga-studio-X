import { waitUntil } from '@vercel/functions';
import Order from '../models/Order.js';
import { generateStructuredResponse } from './geminiService.js';

const auditSchema = {
  type: 'object',
  properties: {
    riskLevel: { type: 'string', enum: ['low', 'medium', 'high'] },
    aiSummary: { type: 'string' },
  },
  required: ['riskLevel', 'aiSummary'],
  additionalProperties: false,
};

const getBaselineRisk = ({ addressComplete, phoneLooksValid, orderHistoryCount, amountBand }) => {
  if (!addressComplete || !phoneLooksValid) return 'high';
  if (orderHistoryCount === 0 && amountBand === 'high') return 'medium';
  return 'low';
};

export const buildOrderAuditSignals = ({ order, orderHistoryCount }) => {
  const address = order?.shippingAddress || {};
  const phone = typeof address.phone === 'string' ? address.phone : '';
  const street = typeof address.address === 'string' ? address.address.trim() : '';
  const city = typeof address.city === 'string' ? address.city.trim() : '';
  const postalCode = typeof address.postalCode === 'string' ? address.postalCode.trim() : '';
  const total = Number(order?.total) || 0;

  return {
    addressComplete: street.length >= 8 && city.length >= 2 && postalCode.length >= 3,
    phoneLooksValid: /^\+?[\d\s()-]{8,20}$/.test(phone),
    orderHistoryCount: Math.max(0, Number(orderHistoryCount) || 0),
    paymentMethod: order?.paymentMethod || 'unknown',
    amountBand: total >= 50000 ? 'high' : total >= 15000 ? 'medium' : 'low',
  };
};

const normalizedRisk = (risk) => ['low', 'medium', 'high'].includes(risk) ? risk : 'medium';
const riskRank = { low: 0, medium: 1, high: 2 };
const higherRisk = (left, right) => riskRank[left] >= riskRank[right] ? left : right;

const auditOrder = async (orderId) => {
  const order = await Order.findById(orderId)
    .select('user shippingAddress total paymentMethod')
    .lean();
  if (!order) return;

  const orderHistoryCount = order.user
    ? await Order.countDocuments({ user: order.user, _id: { $ne: order._id } })
    : 0;
  const signals = buildOrderAuditSignals({ order, orderHistoryCount });
  const baselineRisk = getBaselineRisk(signals);

  try {
    const { data } = await generateStructuredResponse({
      input: JSON.stringify(signals),
      systemInstruction: [
        'Assess order-completeness and fraud-risk indicators from the supplied anonymized signals only.',
        'Do not claim a customer identity, address, phone number, or physical location was verified.',
        'A location cannot be verified from these signals. Keep the summary concise, factual, and non-accusatory.',
      ].join(' '),
      schema: auditSchema,
    });
    const aiSummary = typeof data.aiSummary === 'string' ? data.aiSummary.trim().slice(0, 700) : '';
    await Order.updateOne(
      { _id: orderId },
      {
        $set: {
          'aiAudit.status': 'completed',
          'aiAudit.riskLevel': higherRisk(baselineRisk, normalizedRisk(data.riskLevel)),
          'aiAudit.locationVerified': false,
          'aiAudit.aiSummary': aiSummary || 'Automated review completed using anonymized order signals.',
          'aiAudit.auditedAt': new Date(),
        },
      },
    );
  } catch (error) {
    console.error('Order AI audit was unavailable:', error.name || 'UnknownError');
    await Order.updateOne(
      { _id: orderId },
      {
        $set: {
          'aiAudit.status': 'unavailable',
          'aiAudit.riskLevel': baselineRisk,
          'aiAudit.locationVerified': false,
          'aiAudit.aiSummary': 'Automated review was unavailable; administrator review is still required.',
          'aiAudit.auditedAt': new Date(),
        },
      },
    );
  }
};

export const scheduleOrderAudit = (orderId) => {
  const task = auditOrder(orderId).catch((error) => {
    console.error('Unable to save order AI audit:', error.name || 'UnknownError');
  });

  if (process.env.VERCEL) {
    waitUntil(task);
    return;
  }
  setImmediate(() => task);
};
