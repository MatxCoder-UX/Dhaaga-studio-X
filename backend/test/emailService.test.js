import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertRecipientAccepted,
  getEmailErrorMessage,
  isReservedExampleEmailAddress,
  normalizeSmtpPassword,
  renderRegistrationEmail,
  renderOrderInvoiceEmail,
  resolveMailFromAddress,
  sendMailToRecipient,
} from '../services/emailService.js'

const sampleOrder = {
  orderNumber: 'DS-TEST-1234',
  status: 'pending',
  paymentMethod: 'safepay',
  paymentStatus: 'pending',
  paymentReference: 'tracker-123',
  createdAt: new Date('2026-11-27T09:00:00.000Z'),
  shippingAddress: {
    fullName: 'Test Customer',
    phone: '03001234567',
    address: '12 Sample Street',
    city: 'Lahore',
    postalCode: '54000',
  },
  items: [{
    product: 'product-123',
    name: '<Handwoven & Cotton>',
    price: 2500,
    quantity: 2,
    color: { name: 'Sage', hex: '#789078' },
    size: 'M',
  }],
  subtotal: 5000,
  couponCode: 'SAVE10',
  couponDiscount: 500,
  shippingFee: 250,
  total: 4750,
  currency: 'PKR',
}

test('describes SMTP authentication failures without exposing provider responses', () => {
  assert.match(getEmailErrorMessage({ code: 'EAUTH' }), /SMTP login was rejected/)
})

test('describes SMTP connection failures with configuration guidance', () => {
  assert.match(getEmailErrorMessage({ code: 'ETIMEDOUT' }), /host, port, secure setting/)
})

test('describes rejected sender and recipient addresses', () => {
  assert.match(getEmailErrorMessage({ responseCode: 550 }), /rejected the sender or recipient/)
})

test('removes Gmail app-password spacing without changing other SMTP passwords', () => {
  assert.equal(normalizeSmtpPassword(' abcd efgh ijkl mnop ', 'smtp.gmail.com'), 'abcdefghijklmnop')
  assert.equal(normalizeSmtpPassword(' custom password ', 'mail.example.com'), 'custom password')
})

test('recognizes reserved example and test email domains', () => {
  assert.equal(isReservedExampleEmailAddress('admin@example.com'), true)
  assert.equal(isReservedExampleEmailAddress('shop@mail.example.org'), true)
  assert.equal(isReservedExampleEmailAddress('customer@gmail.com'), false)
})

test('requires SMTP to accept the verification email recipient', () => {
  assert.doesNotThrow(() => assertRecipientAccepted(
    { accepted: ['Customer@Example.com'] },
    'customer@example.com',
  ))
  assert.throws(
    () => assertRecipientAccepted({ accepted: [], rejected: ['customer@example.com'] }, 'customer@example.com'),
    { code: 'EENVELOPE' },
  )
})

test('requires SMTP to accept order email recipients before reporting success', async () => {
  const acceptedTransporter = {
    sendMail: async () => ({ accepted: ['customer@example.com'] }),
  }
  const rejectedTransporter = {
    sendMail: async () => ({ accepted: [], rejected: ['customer@example.com'] }),
  }

  await assert.doesNotReject(sendMailToRecipient(
    acceptedTransporter,
    { to: 'customer@example.com' },
    'customer@example.com',
  ))
  await assert.rejects(sendMailToRecipient(
    rejectedTransporter,
    { to: 'customer@example.com' },
    'customer@example.com',
  ), { code: 'EENVELOPE' })
})

test('uses the authenticated Gmail account when configured sender does not match', () => {
  assert.equal(
    resolveMailFromAddress('orders@another.example', 'shop@gmail.com', 'smtp.gmail.com'),
    'shop@gmail.com',
  )
  assert.equal(
    resolveMailFromAddress('Dhaaga Studio <shop@gmail.com>', 'shop@gmail.com', 'smtp.gmail.com'),
    'shop@gmail.com',
  )
  assert.equal(
    resolveMailFromAddress('orders@another.example', 'shop@example.com', 'mail.example.com'),
    'orders@another.example',
  )
})

test('renders registration emails without external images or links', () => {
  const html = renderRegistrationEmail({ name: '<Customer>', code: '<123456>' })

  assert.match(html, /Hello &lt;Customer&gt;/)
  assert.match(html, /&lt;123456&gt;/)
  assert.match(html, /expires in 3 minutes/i)
  assert.doesNotMatch(html, /<(?:img|a)\b|\b(?:src|href)=/i)
})

test('does not expose raw SMTP error messages', () => {
  const message = getEmailErrorMessage({ message: 'private server response with credentials' })
  assert.doesNotMatch(message, /private server response|credentials/)
  assert.match(message, /Check the SMTP configuration/)
})

test('renders order email as an escaped invoice with item and payment totals', () => {
  const html = renderOrderInvoiceEmail({
    heading: 'Thank you for your order.',
    eyebrow: 'ORDER RECEIVED',
    greeting: 'Hello Test Customer.',
    order: sampleOrder,
    customerEmail: 'customer@example.com',
    footer: 'Your order is being prepared.',
    action: {
      label: 'View your orders',
      url: 'https://store.example/orders?source=email&order=123',
    },
  })

  assert.match(html, /INVOICE/)
  assert.match(html, /DS-TEST-1234/)
  assert.match(html, /DESCRIPTION/)
  assert.match(html, /&lt;Handwoven &amp; Cotton&gt;/)
  assert.match(html, /customer@example\.com/)
  assert.match(html, /Payment status · pending/)
  assert.match(html, /Rs 4,750/)
  assert.match(html, /orders\?source=email&amp;order=123/)
})
