import jwt from 'jsonwebtoken';

const actionStatuses = new Set(['confirmed', 'shipped', 'delivered']);
const tokenOptions = {
  algorithm: 'HS256',
  audience: 'order-email-action',
  issuer: 'dhaaga-studio',
};

export const createOrderEmailActionToken = ({ orderId, adminId, status }) => {
  if (!orderId || !adminId || !actionStatuses.has(status)) {
    throw new TypeError('A valid order, administrator, and next status are required.');
  }

  return jwt.sign(
    { orderId: String(orderId), action: status, purpose: 'order-email-action' },
    process.env.JWT_SECRET,
    { ...tokenOptions, subject: String(adminId), expiresIn: '48h' },
  );
};

export const verifyOrderEmailActionToken = (token) => {
  if (typeof token !== 'string' || !token) {
    throw new jwt.JsonWebTokenError('Invalid order action token.');
  }

  const payload = jwt.verify(token, process.env.JWT_SECRET, {
    ...tokenOptions,
    algorithms: ['HS256'],
  });
  if (
    typeof payload !== 'object'
    || payload.purpose !== 'order-email-action'
    || typeof payload.orderId !== 'string'
    || typeof payload.sub !== 'string'
    || !actionStatuses.has(payload.action)
  ) {
    throw new jwt.JsonWebTokenError('Invalid order action token.');
  }

  return { orderId: payload.orderId, adminId: payload.sub, status: payload.action };
};
