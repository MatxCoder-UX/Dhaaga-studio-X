import nodemailer from 'nodemailer';

export const isEmailConfigured = () => Boolean(
  process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim(),
);

export const normalizeSmtpPassword = (password, host) => {
  const trimmedPassword = password.trim();
  return host.trim().toLowerCase() === 'smtp.gmail.com'
    ? trimmedPassword.replace(/\s+/g, '')
    : trimmedPassword;
};

export const isReservedExampleEmailAddress = (email) => {
  const domain = typeof email === 'string' ? email.trim().toLowerCase().split('@').pop() : ''
  return ['example.com', 'example.org', 'example.net', 'test', 'invalid', 'localhost']
    .some((reservedDomain) => domain === reservedDomain || domain.endsWith(`.${reservedDomain}`))
}

let transporter

export const getEmailErrorMessage = (error) => {
  const code = error?.code
  const responseCode = Number(error?.responseCode)
  if (code === 'EAUTH' || responseCode === 535) {
    return 'SMTP login was rejected. Check the email username and app password in backend configuration.'
  }
  if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND'].includes(code)) {
    return 'Could not connect to the SMTP mail server. Check the host, port, secure setting, and network.'
  }
  if (code === 'EENVELOPE' || responseCode === 550 || responseCode === 553) {
    return 'The SMTP server rejected the sender or recipient address. Check the configured sender and recipient.'
  }
  if (responseCode >= 400) {
    return `The SMTP server temporarily or permanently rejected the message (response ${responseCode}). Check the mail provider limits and configuration.`
  }
  return 'Email delivery failed. Check the SMTP configuration and backend logs.'
}

export const assertRecipientAccepted = (info, recipient) => {
  const normalizedRecipient = recipient.trim().toLowerCase()
  const wasAccepted = Array.isArray(info?.accepted) && info.accepted.some((entry) => {
    const address = typeof entry === 'string' ? entry : entry?.address
    return typeof address === 'string' && address.trim().toLowerCase() === normalizedRecipient
  })
  if (wasAccepted) return

  const error = new Error('SMTP server did not accept the recipient.')
  error.code = 'EENVELOPE'
  throw error
}

export const sendMailToRecipient = async (transporter, message, recipient) => {
  const info = await transporter.sendMail(message)
  assertRecipientAccepted(info, recipient)
  return info
}

export const resolveMailFromAddress = (configuredFrom, smtpUser, host) => {
  const authenticatedAddress = smtpUser.trim()
  const configuredAddress = configuredFrom?.trim().match(/<([^<>]+)>/)?.[1] || configuredFrom?.trim()
  if (!configuredAddress) return authenticatedAddress
  if (
    host.trim().toLowerCase() === 'smtp.gmail.com'
    && configuredAddress.toLowerCase() !== authenticatedAddress.toLowerCase()
  ) {
    return authenticatedAddress
  }
  return configuredAddress
}

export const logEmailError = (context, error) => {
  console.error(`${context}:`, {
    code: error?.code || 'UNKNOWN',
    responseCode: error?.responseCode || null,
    command: error?.command || null,
  })
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
})[character]);

const createTransporter = () => {
  if (transporter) return transporter
  if (!isEmailConfigured()) throw new Error('Email delivery is not configured.');
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 465;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number.');
  }
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === 'true'
    : port === 465;
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    pool: true,
    maxConnections: 2,
    maxMessages: 100,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: normalizeSmtpPassword(process.env.SMTP_PASS, host),
    },
  })
  return transporter
}

const getMailFrom = () => {
  const configuredFrom = process.env.SMTP_FROM?.trim()
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const authenticatedAddress = process.env.SMTP_USER.trim()
  const address = resolveMailFromAddress(configuredFrom, authenticatedAddress, host)
  const configuredAddress = configuredFrom?.match(/<([^<>]+)>/)?.[1] || configuredFrom
  if (
    host.toLowerCase() === 'smtp.gmail.com'
    && configuredAddress
    && configuredAddress.toLowerCase() !== authenticatedAddress.toLowerCase()
  ) {
    console.warn('SMTP_FROM does not match SMTP_USER for Gmail; using the authenticated account as sender.')
  }
  return { name: 'Dhaaga Studio', address }
}

const getClientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '')

const emailShell = ({ preheader, content, invoiceNumber }) => {
  const clientUrl = getClientUrl()
  const logoUrl = `${clientUrl}/dhaaga-thread-mark.svg`
  const masthead = invoiceNumber
    ? `<tr><td bgcolor="#172943" style="padding:21px 26px;background:#172943;border-bottom:6px solid #f1a116"><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td width="52" valign="middle" style="width:52px;padding-right:11px"><a href="${escapeHtml(clientUrl)}" style="display:block;text-decoration:none"><img src="${escapeHtml(logoUrl)}" alt="Dhaaga Studio thread logo" width="44" height="44" style="display:block;width:44px;height:44px;border:0"></a></td><td valign="middle"><a href="${escapeHtml(clientUrl)}" style="color:#fff;text-decoration:none"><span style="display:block;color:#fff;font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:bold;letter-spacing:3px;line-height:1.2">DHAAGA</span><span style="display:block;margin-top:3px;color:#d4d8de;font-size:8px;font-weight:bold;letter-spacing:3px;line-height:1.2">STUDIO · EVERYDAY STYLE</span></a></td><td align="center" valign="middle" style="width:38px;color:#f1a116;font-size:25px;font-weight:bold;letter-spacing:-5px">&#47;&#47;&#47;</td><td align="right" valign="middle"><strong style="display:block;color:#f1a116;font-size:21px;letter-spacing:1px">INVOICE</strong><span style="display:block;margin-top:5px;color:#e4e8ec;font-size:8px;letter-spacing:.5px">NO. ${escapeHtml(invoiceNumber)}</span></td></tr></table></td></tr>`
    : `<tr><td bgcolor="#29372d" style="padding:22px 28px;border-bottom:3px solid #c9ad84;background:#29372d"><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tr><td width="54" valign="middle" style="width:54px;padding-right:12px"><a href="${escapeHtml(clientUrl)}" style="display:block;text-decoration:none"><img src="${escapeHtml(logoUrl)}" alt="Dhaaga Studio thread logo" width="48" height="48" style="display:block;width:48px;height:48px;border:0"></a></td><td valign="middle"><a href="${escapeHtml(clientUrl)}" style="color:#fffdf7;text-decoration:none"><span style="display:block;color:#fffdf7;font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:bold;letter-spacing:3px;line-height:1.2">DHAAGA</span><span style="display:block;margin-top:3px;color:#e3c18f;font-size:9px;font-weight:bold;letter-spacing:4px;line-height:1.2">STUDIO</span></a></td><td align="right" valign="middle" style="color:#d8d8ca;font-size:9px;letter-spacing:1px">THOUGHTFUL<br>EVERYDAY STYLE</td></tr></table></td></tr>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f0e8;font-family:Arial,Helvetica,sans-serif;color:#343a32"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}</div><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f3f0e8" style="width:100%;background:#f3f0e8"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="620" border="0" cellspacing="0" cellpadding="0" style="width:100%;max-width:620px;border:1px solid #e4e0d5;background:#fffefa">${masthead}${content}<tr><td align="center" bgcolor="#f8f6f0" style="padding:20px 28px;background:#f8f6f0;border-top:1px solid #e9e5db"><p style="margin:0;color:#465342;font-family:Georgia,'Times New Roman',serif;font-size:13px;font-weight:bold;letter-spacing:2px">DHAAGA STUDIO</p><p style="margin:7px 0 0;color:#77796f;font-size:11px;line-height:1.6">Thoughtfully selected style, sent with care.</p><p style="margin:9px 0 0;color:#929187;font-size:10px;line-height:1.5">This is an automated email from Dhaaga Studio.</p></td></tr></table></td></tr></table></body></html>`
}

export const renderRegistrationEmail = ({ name, code }) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;background:#f3f0e8;font-family:Arial,Helvetica,sans-serif;color:#343a32"><main style="max-width:520px;margin:0 auto;padding:28px;background:#fffefa;border:1px solid #e4e0d5"><p style="margin:0 0 24px;color:#465342;font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:bold;letter-spacing:3px">DHAAGA STUDIO</p><p style="margin:0;color:#a1784e;font-size:10px;font-weight:bold;letter-spacing:2px">ACCOUNT SECURITY</p><h1 style="margin:12px 0;color:#30392f;font-family:Georgia,'Times New Roman',serif;font-size:25px;font-weight:400">Verify your email</h1><p style="margin:0;color:#6e7167;font-size:14px;line-height:1.7">Hello ${escapeHtml(name)}, enter this code to finish creating your Dhaaga Studio account.</p><p style="margin:24px 0;padding:18px;text-align:center;background:#f1f2eb;border:1px solid #e4e7dc;color:#374535;font-size:28px;font-weight:bold;letter-spacing:8px">${escapeHtml(code)}</p><p style="margin:0;color:#85867d;font-size:12px;line-height:1.7">This code expires in 3 minutes. If you did not request it, you can safely ignore this email.</p></main></body></html>`

export const sendAdminTestEmail = async (email) => {
  const mailTransporter = createTransporter()
  await sendMailToRecipient(mailTransporter, {
    from: getMailFrom(),
    to: email,
    subject: 'Dhaaga Studio email delivery test',
    text: 'Your Dhaaga Studio email setup is working. This is a test message sent from the admin dashboard.',
    html: emailShell({
      preheader: 'A test email from your Dhaaga Studio store.',
      content: '<tr><td style="padding:32px 30px"><p style="margin:0;color:#a1784e;font-size:10px;font-weight:bold;letter-spacing:2px">EMAIL CHECK</p><h1 style="margin:13px 0 9px;color:#30392f;font-family:Georgia,serif;font-size:25px;font-weight:400">Your email is working.</h1><p style="margin:0;color:#6e7167;font-size:13px;line-height:1.7">This test confirms that Dhaaga Studio can connect to your mail provider and submit messages.</p></td></tr>',
    }),
  }, email)
}

const complaintEmailDetails = (complaint) => {
  const rows = [
    ['Customer', complaint.name],
    ['Email', complaint.email],
    ['Phone', complaint.phoneNumber || 'Not provided'],
    ['Order reference', complaint.orderNumber || 'Not provided'],
    ['Subject', complaint.subject],
    ['Received', new Intl.DateTimeFormat('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Karachi',
    }).format(new Date(complaint.createdAt))],
  ]
  return `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;margin-top:20px;border-collapse:collapse">${rows.map(([label, value]) => `<tr><td width="34%" valign="top" style="width:34%;border:1px solid #e8e2d8;background:#faf8f3;padding:10px;color:#77796f;font-size:10px">${escapeHtml(label)}</td><td valign="top" style="border:1px solid #e8e2d8;padding:10px;color:#343a32;font-size:11px;line-height:1.6">${escapeHtml(value)}</td></tr>`).join('')}</table>`
}

const complaintEmailMessage = (message) => (
  `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f8f6f0" style="width:100%;margin-top:16px;background:#f8f6f0;border-left:3px solid #c9ad84"><tr><td style="padding:15px;color:#50564b;font-size:12px;line-height:1.8;white-space:normal">${escapeHtml(message).replace(/\r?\n/g, '<br>')}</td></tr></table>`
)

export const sendAdminComplaintEmail = async ({ complaint, recipient }) => {
  const mailTransporter = createTransporter()
  await mailTransporter.sendMail({
    from: getMailFrom(),
    to: recipient,
    replyTo: { name: complaint.name, address: complaint.email },
    subject: `New customer complaint · ${complaint.subject}`,
    text: [
      `New customer complaint from ${complaint.name}.`,
      `Email: ${complaint.email}`,
      `Phone: ${complaint.phoneNumber || 'Not provided'}`,
      `Order reference: ${complaint.orderNumber || 'Not provided'}`,
      `Subject: ${complaint.subject}`,
      `Received: ${new Date(complaint.createdAt).toISOString()}`,
      '',
      complaint.message,
      '',
      `Review this complaint in the admin dashboard: ${getClientUrl()}/admin`,
    ].join('\n'),
    html: emailShell({
      preheader: `New customer complaint: ${complaint.subject}`,
      content: `<tr><td style="padding:30px"><p style="margin:0;color:#a1784e;font-size:10px;font-weight:bold;letter-spacing:2px">CUSTOMER CARE / NEW COMPLAINT</p><h1 style="margin:13px 0 9px;color:#30392f;font-family:Georgia,serif;font-size:25px;font-weight:400">A customer needs help.</h1><p style="margin:0;color:#6e7167;font-size:13px;line-height:1.7">Review the details below and reply from your admin dashboard.</p>${complaintEmailDetails(complaint)}${complaintEmailMessage(complaint.message)}<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin-top:22px"><tr><td bgcolor="#29372d" style="background:#29372d"><a href="${escapeHtml(`${getClientUrl()}/admin`)}" style="display:inline-block;padding:13px 18px;color:#fffdf7;font-size:11px;font-weight:bold;text-decoration:none">Open complaints dashboard</a></td></tr></table></td></tr>`,
    }),
  })
}

export const sendComplaintAcknowledgementEmail = async (complaint) => {
  const mailTransporter = createTransporter()
  const safeName = escapeHtml(complaint.name)
  await mailTransporter.sendMail({
    from: getMailFrom(),
    to: complaint.email,
    subject: 'We received your complaint · Dhaaga Studio',
    text: [
      `Hello ${complaint.name},`,
      '',
      'We have received your complaint and our customer care team will review it.',
      `Subject: ${complaint.subject}`,
      complaint.orderNumber ? `Order reference: ${complaint.orderNumber}` : '',
      '',
      'We will reply to this email address as soon as we can.',
      'Dhaaga Studio Customer Care',
    ].filter(Boolean).join('\n'),
    html: emailShell({
      preheader: 'Your complaint has reached the Dhaaga Studio customer care team.',
      content: `<tr><td style="padding:32px 30px 34px"><p style="margin:0;color:#a1784e;font-size:10px;font-weight:bold;letter-spacing:2px">CUSTOMER CARE / COMPLAINT RECEIVED</p><h1 style="margin:13px 0 9px;color:#30392f;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400">We&apos;ve received your complaint.</h1><p style="margin:0;color:#6e7167;font-size:13px;line-height:1.8">Hello ${safeName}, thank you for contacting us. Our team will review your complaint and reply to this email address.</p><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f1f2eb" style="width:100%;margin-top:21px;background:#f1f2eb;border:1px solid #e4e7dc"><tr><td style="padding:16px"><span style="display:block;margin-bottom:7px;color:#69715f;font-size:9px;font-weight:bold;letter-spacing:1.5px">YOUR COMPLAINT</span><strong style="display:block;color:#374535;font-size:12px">${escapeHtml(complaint.subject)}</strong>${complaint.orderNumber ? `<span style="display:block;margin-top:6px;color:#72766c;font-size:10px">Order reference · ${escapeHtml(complaint.orderNumber)}</span>` : ''}<div style="margin-top:12px;color:#656b60;font-size:11px;line-height:1.7">${escapeHtml(complaint.message).replace(/\r?\n/g, '<br>')}</div></td></tr></table><p style="margin:19px 0 0;color:#85867d;font-size:11px;line-height:1.7">Please keep this email for your records. If you did not send this complaint, you can ignore it.</p></td></tr>`,
    }),
  })
}

export const sendComplaintReplyEmail = async ({ complaint, reply }) => {
  const mailTransporter = createTransporter()
  const safeName = escapeHtml(complaint.name)
  await mailTransporter.sendMail({
    from: getMailFrom(),
    to: complaint.email,
    subject: `A response to your complaint · Dhaaga Studio`,
    text: [
      `Hello ${complaint.name},`,
      '',
      'Our customer care team has replied to your complaint.',
      `Your complaint: ${complaint.subject}`,
      '',
      reply,
      '',
      'Dhaaga Studio Customer Care',
    ].join('\n'),
    html: emailShell({
      preheader: 'Dhaaga Studio customer care has replied to your complaint.',
      content: `<tr><td style="padding:32px 30px 34px"><p style="margin:0;color:#a1784e;font-size:10px;font-weight:bold;letter-spacing:2px">CUSTOMER CARE / COMPLAINT RESPONSE</p><h1 style="margin:13px 0 9px;color:#30392f;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400">A reply from our team.</h1><p style="margin:0;color:#6e7167;font-size:13px;line-height:1.8">Hello ${safeName}, our team has responded to your complaint about <strong>${escapeHtml(complaint.subject)}</strong>.</p>${complaintEmailMessage(reply)}<p style="margin:19px 0 0;color:#85867d;font-size:11px;line-height:1.7">If you need more help, reply to this email or contact our customer care team.</p></td></tr>`,
    }),
  })
}

export const sendRegistrationEmail = async ({ email, name, code }) => {
  const transporter = createTransporter()
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: email,
    subject: 'Your Dhaaga Studio verification code',
    text: `Hello ${name},\n\nYour Dhaaga Studio verification code is ${code}. It expires in 3 minutes. If you did not request this code, you can ignore this email.`,
    html: renderRegistrationEmail({ name, code }),
  }, email)
};

const formatOrderPrice = (amount) =>
  `Rs ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(amount)}`

const getOrderDetails = (order, customerEmail) => {
  const address = order.shippingAddress
  const itemText = order.items.map((item) => (
    `${item.name} × ${item.quantity}${item.color?.name ? ` — Color: ${item.color.name}` : ''}${item.size ? ` — Size: ${item.size}` : ''} — ${formatOrderPrice(item.price * item.quantity)}`
  ))
  const itemHtml = order.items.map((item) => (
    `<tr><td style="padding:11px 9px;border-bottom:1px solid #e8e5dc;color:#303b48;font-size:11px;line-height:1.5"><strong>${escapeHtml(item.name)}</strong>${item.color?.name || item.size ? `<br><span style="color:#77796f;font-size:10px">${[item.color?.name && `Color: ${escapeHtml(item.color.name)}`, item.size && `Size: ${escapeHtml(item.size)}`].filter(Boolean).join(' · ')}</span>` : ''}</td><td align="center" style="padding:11px 5px;border-bottom:1px solid #e8e5dc;color:#454a41;font-size:10px">${escapeHtml(item.quantity)}</td><td align="right" style="padding:11px 5px;border-bottom:1px solid #e8e5dc;color:#454a41;white-space:nowrap;font-size:10px">${formatOrderPrice(item.price)}</td><td align="right" style="padding:11px 9px;border-bottom:1px solid #e8e5dc;color:#303b48;white-space:nowrap;font-size:10px">${formatOrderPrice(item.price * item.quantity)}</td></tr>`
  )).join('')
  const addressText = `${address.fullName}, ${address.address}, ${address.city}, ${address.postalCode} · ${address.phone}`
  const addressHtml = `<strong>${escapeHtml(address.fullName)}</strong><br>${escapeHtml(address.address)}<br>${escapeHtml(`${address.city} ${address.postalCode}`)}<br>${escapeHtml(address.phone)}`
  const paymentText = order.paymentMethod === 'safepay'
    ? 'Safepay card'
    : (order.paymentMethod || 'cash_on_delivery').replaceAll('_', ' ')
  const paymentStatus = order.paymentStatus || 'unpaid'
  const orderDate = order.createdAt && !Number.isNaN(new Date(order.createdAt).getTime())
    ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(new Date(order.createdAt))
    : 'Date unavailable'
  const couponText = order.couponCode
    ? `Coupon ${order.couponCode}: -${formatOrderPrice(order.couponDiscount)}`
    : ''
  const couponHtml = order.couponCode
    ? `<tr><td colspan="3" style="padding:10px;color:#526444;font-size:11px">Discount · ${escapeHtml(order.couponCode)}</td><td align="right" style="padding:10px;color:#526444;white-space:nowrap;font-size:11px">-${formatOrderPrice(order.couponDiscount)}</td></tr>`
    : ''
  const summaryHtml = `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border:1px solid #e8e5dc;border-collapse:collapse;table-layout:fixed"><thead><tr><th align="left" style="width:48%;padding:10px 9px;background:#f09a0e;color:#fff;font-size:8px;letter-spacing:.7px">DESCRIPTION</th><th align="center" style="width:10%;padding:10px 4px;background:#f09a0e;color:#fff;font-size:8px">QTY</th><th align="right" style="width:20%;padding:10px 4px;background:#f09a0e;color:#fff;font-size:8px">PRICE</th><th align="right" style="width:22%;padding:10px 9px;background:#f09a0e;color:#fff;font-size:8px">AMOUNT</th></tr></thead><tbody>${itemHtml}<tr><td colspan="3" style="padding:10px 9px;color:#73766d;font-size:11px">Subtotal</td><td align="right" style="padding:10px 9px;color:#73766d;white-space:nowrap;font-size:11px">${formatOrderPrice(order.subtotal)}</td></tr>${couponHtml}<tr><td colspan="3" style="padding:10px 9px;color:#73766d;font-size:11px">Delivery</td><td align="right" style="padding:10px 9px;color:#73766d;white-space:nowrap;font-size:11px">${order.shippingFee ? formatOrderPrice(order.shippingFee) : 'Free'}</td></tr><tr><td colspan="3" style="padding:13px 9px;border-top:2px solid #1b2e48;background:#1b2e48;color:#fff;font-size:12px;font-weight:bold">TOTAL</td><td align="right" style="padding:13px 9px;border-top:2px solid #1b2e48;background:#1b2e48;color:#f7ae2c;white-space:nowrap;font-size:13px;font-weight:bold">${formatOrderPrice(order.total)}</td></tr></tbody></table>`
  return {
    itemText,
    addressText,
    addressHtml,
    paymentText,
    paymentStatus,
    orderDate,
    customerEmail,
    couponText,
    summaryHtml,
  }
}

const orderEmailHtml = ({ heading, greeting, eyebrow, order, details, footer, action }) => {
  const actionHtml = action
    ? `<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin-top:22px"><tr><td bgcolor="#f1a116" style="background:#f1a116"><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:13px 19px;color:#172943;font-size:11px;font-weight:bold;letter-spacing:.3px;text-decoration:none">${escapeHtml(action.label)}</a></td></tr></table>`
    : ''
  const paymentReferenceHtml = order.paymentReference
    ? `<br><span style="color:#58606b;font-size:10px">Reference: ${escapeHtml(order.paymentReference)}</span>`
    : ''
  return emailShell({
    preheader: `${heading} Order ${order.orderNumber}.`,
    invoiceNumber: order.orderNumber,
    content: `<tr><td style="padding:28px 26px 30px"><p style="margin:0;color:#bd790e;font-size:9px;font-weight:bold;letter-spacing:1.8px">${escapeHtml(eyebrow)}</p><h1 style="margin:10px 0 8px;color:#1b2e48;font-family:Georgia,'Times New Roman',serif;font-size:25px;font-weight:500;line-height:1.25">${escapeHtml(heading)}</h1><p style="margin:0;color:#626a72;font-size:12px;line-height:1.7">${greeting}</p><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;margin-top:18px;border-collapse:collapse"><tr><td width="50%" valign="top" style="width:50%;border:1px solid #e7e4dc;background:#faf9f6;padding:13px"><span style="display:block;margin-bottom:8px;color:#bd790e;font-size:8px;font-weight:bold;letter-spacing:1px">INVOICE TO</span><span style="color:#303b48;font-size:11px;line-height:1.8">${details.addressHtml}${details.customerEmail ? `<br>${escapeHtml(details.customerEmail)}` : ''}</span></td><td width="50%" valign="top" style="width:50%;border:1px solid #e7e4dc;background:#faf9f6;padding:13px"><span style="display:block;margin-bottom:8px;color:#bd790e;font-size:8px;font-weight:bold;letter-spacing:1px">INVOICE FROM</span><strong style="display:block;color:#303b48;font-size:11px">Dhaaga Studio</strong><span style="display:block;margin-top:4px;color:#73777c;font-size:10px;line-height:1.6">Fashion and everyday essentials<br>Order date · ${escapeHtml(details.orderDate)}</span></td></tr></table><h2 style="margin:22px 0 8px;color:#1b2e48;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:500">Order details</h2>${details.summaryHtml}<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;margin-top:16px;border-collapse:collapse"><tr><td width="50%" valign="top" style="width:50%;border:1px solid #e7e4dc;padding:12px"><span style="display:block;margin-bottom:7px;color:#bd790e;font-size:8px;font-weight:bold;letter-spacing:1px">PAYMENT DETAILS</span><strong style="display:block;color:#303b48;font-size:10px">${escapeHtml(details.paymentText)}</strong><span style="display:block;margin-top:5px;color:#73777c;font-size:10px">Payment status · ${escapeHtml(details.paymentStatus)}</span>${paymentReferenceHtml}</td><td width="50%" valign="top" style="width:50%;border:1px solid #e7e4dc;padding:12px"><span style="display:block;margin-bottom:7px;color:#bd790e;font-size:8px;font-weight:bold;letter-spacing:1px">ORDER STATUS</span><strong style="display:block;color:#303b48;font-size:10px">${escapeHtml(order.status)}</strong><span style="display:block;margin-top:5px;color:#73777c;font-size:10px">Keep this invoice for your records.</span></td></tr></table>${actionHtml}<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f1f4f7" style="width:100%;margin-top:20px;background:#f1f4f7;border-left:3px solid #f1a116"><tr><td style="padding:13px 14px;color:#59636d;font-size:10px;line-height:1.7">${footer}</td></tr></table></td></tr>`,
  })
}

export const renderOrderInvoiceEmail = ({ heading, greeting, eyebrow, order, customerEmail, footer, action }) => (
  orderEmailHtml({
    heading,
    greeting,
    eyebrow,
    order,
    details: getOrderDetails(order, customerEmail),
    footer,
    action,
  })
)

export const sendCustomerOrderEmail = async ({ order, customerEmail }) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  const estimatedDelivery = 'Your order is expected to arrive within 3-4 working days after confirmation.'
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: customerEmail,
    subject: `Order received · ${order.orderNumber} · Dhaaga Studio`,
    text: [
      `Hello ${order.shippingAddress.fullName},`,
      `We have received order ${order.orderNumber}.`,
      ...details.itemText,
      `Subtotal: ${formatOrderPrice(order.subtotal)}`,
      details.couponText,
      `Delivery: ${order.shippingFee ? formatOrderPrice(order.shippingFee) : 'Free'}`,
      `Total: ${formatOrderPrice(order.total)}`,
      `Delivery address: ${details.addressText}`,
      estimatedDelivery,
    ].filter(Boolean).join('\n'),
    html: renderOrderInvoiceEmail({
      heading: 'Thank you for your order.',
      eyebrow: 'ORDER RECEIVED',
      greeting: `Hello ${escapeHtml(order.shippingAddress.fullName)}, we have received your order and our team will prepare it with care.`,
      order,
      customerEmail,
      footer: estimatedDelivery,
      action: { label: 'View your orders', url: `${getClientUrl()}/orders` },
    }),
  }, customerEmail)
}

export const sendCustomerOrderConfirmationEmail = async ({ order, customerEmail }) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: customerEmail,
    subject: `Order ${order.orderNumber} confirmed · Dhaaga Studio`,
    text: [
      `Hello ${order.shippingAddress.fullName},`,
      `Good news - your order ${order.orderNumber} has been confirmed.`,
      ...details.itemText,
      `Delivery: ${order.shippingFee ? formatOrderPrice(order.shippingFee) : 'Free'}`,
      `Total: ${formatOrderPrice(order.total)}`,
      `Delivery address: ${details.addressText}`,
      'Estimated delivery: 3-4 working days after confirmation.',
    ].join('\n'),
    html: renderOrderInvoiceEmail({
      heading: 'Your order is confirmed.',
      eyebrow: 'ORDER CONFIRMED',
      greeting: `Hello ${escapeHtml(order.shippingAddress.fullName)}, our team has confirmed your order and will prepare it for delivery.`,
      order,
      customerEmail,
      footer: 'Estimated delivery is 3-4 working days after confirmation. We will keep you updated.',
      action: { label: 'View your orders', url: `${getClientUrl()}/orders` },
    }),
  }, customerEmail)
}

export const sendCustomerPaymentReceivedEmail = async ({ order, customerEmail }) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: customerEmail,
    subject: `Payment received · Order ${order.orderNumber}`,
    text: [
      `Hello ${order.shippingAddress.fullName},`,
      `Your payment for order ${order.orderNumber} has been confirmed.`,
      `Payment method: ${details.paymentText}`,
      `Total paid: ${formatOrderPrice(order.total)}`,
      `Payment reference: ${order.paymentReference || 'Confirmed by store'}`,
      `Delivery address: ${details.addressText}`,
    ].join('\n'),
    html: renderOrderInvoiceEmail({
      heading: 'Payment confirmed.',
      eyebrow: 'PAYMENT RECEIVED',
      greeting: `Hello ${escapeHtml(order.shippingAddress.fullName)}, your payment for order ${escapeHtml(order.orderNumber)} has been received and verified.`,
      order,
      customerEmail,
      footer: 'We will prepare your parcel and update the order status as it progresses.',
      action: { label: 'View your orders', url: `${getClientUrl()}/orders` },
    }),
  }, customerEmail)
}

export const sendCustomerOrderShippedEmail = async ({ order, customerEmail }) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: customerEmail,
    subject: `Your order ${order.orderNumber} is on the way`,
    text: [
      `Hello ${order.shippingAddress.fullName},`,
      `Good news - order ${order.orderNumber} has been shipped and is on the way.`,
      ...details.itemText,
      `Delivery address: ${details.addressText}`,
      'Estimated delivery: 3-4 working days.',
    ].join('\n'),
    html: renderOrderInvoiceEmail({
      heading: 'Your order is on the way.',
      eyebrow: 'ON ITS WAY',
      greeting: `Hello ${escapeHtml(order.shippingAddress.fullName)}, your order ${escapeHtml(order.orderNumber)} has been handed to the delivery process.`,
      order,
      customerEmail,
      footer: 'Estimated delivery is 3-4 working days. Thank you for shopping with Dhaaga Studio.',
      action: { label: 'View your orders', url: `${getClientUrl()}/orders` },
    }),
  }, customerEmail)
}

export const sendCustomerOrderDeliveredEmail = async ({ order, customerEmail }) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  const storeUrl = getClientUrl()
  const reviewLinks = order.items
    .map((item) => {
      const productId = item.product && typeof item.product === 'object' && item.product._id
        ? item.product._id
        : item.product
      if (!productId) return null
      return {
        name: item.name,
        url: `${storeUrl}/products/${encodeURIComponent(String(productId))}?order=${encodeURIComponent(String(order._id))}#reviews`,
      }
    })
    .filter(Boolean)
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: customerEmail,
    subject: `Delivered: order ${order.orderNumber} · Share your review`,
    text: [
      `Hello ${order.shippingAddress.fullName},`,
      `Your order ${order.orderNumber} has been delivered.`,
      ...details.itemText,
      'Write a review for a product:',
      ...reviewLinks.map(({ name, url }) => `${name}: ${url}`),
      'We would love to know how much you liked your Dhaaga Studio pieces.',
    ].join('\n'),
    html: renderOrderInvoiceEmail({
      heading: 'Your order has arrived.',
      eyebrow: 'DELIVERED',
      greeting: `Hello ${escapeHtml(order.shippingAddress.fullName)}, your order ${escapeHtml(order.orderNumber)} has been delivered.`,
      order,
      customerEmail,
      footer: `How do you like your pieces?<br>${reviewLinks.map(({ name, url }) => (
        `<a href="${escapeHtml(url)}" style="display:inline-block;margin:8px 8px 0 0;padding:10px 12px;background:#3c493d;color:#fffdf7;font-weight:bold;font-size:10px;text-decoration:none">Review ${escapeHtml(name)}</a>`
      )).join('<br>')}`,
    }),
  }, customerEmail)
}

const sendAdminOrderNotification = async ({
  order,
  customerEmail,
  adminEmail,
  subject,
  heading,
  eyebrow,
  greeting,
  footer,
  actionUrl,
  actionLabel,
}) => {
  const transporter = createTransporter()
  const details = getOrderDetails(order, customerEmail)
  await sendMailToRecipient(transporter, {
    from: getMailFrom(),
    to: adminEmail,
    subject,
    text: [
      greeting,
      ...details.itemText,
      `Subtotal: ${formatOrderPrice(order.subtotal)}`,
      details.couponText,
      `Delivery: ${order.shippingFee ? formatOrderPrice(order.shippingFee) : 'Free'}`,
      `Total: ${formatOrderPrice(order.total)}`,
      `Address: ${details.addressText}`,
      `Payment: ${details.paymentText}`,
      order.paymentReference ? `Payment reference: ${order.paymentReference}` : '',
      actionUrl ? `${actionLabel}: ${actionUrl}` : '',
    ].filter(Boolean).join('\n'),
    html: renderOrderInvoiceEmail({
      heading,
      eyebrow,
      greeting: escapeHtml(greeting),
      order,
      customerEmail,
      footer,
      action: actionUrl ? { label: actionLabel, url: actionUrl } : null,
    }),
  }, adminEmail)
}

export const sendAdminOrderEmail = async ({ order, customerEmail, adminEmail, actionUrl }) => (
  sendAdminOrderNotification({
    order,
    customerEmail,
    adminEmail,
    subject: `New order ${order.orderNumber} · Dhaaga Studio`,
    heading: 'A new order needs attention.',
    eyebrow: 'NEW ORDER · ACTION REQUIRED',
    greeting: `New order from ${order.shippingAddress.fullName} (${customerEmail}).`,
    footer: actionUrl
      ? 'Confirm the order using the secure action button below.'
      : 'Review and update this order from the administrator dashboard.',
    actionUrl,
    actionLabel: 'Confirm order',
  })
)
