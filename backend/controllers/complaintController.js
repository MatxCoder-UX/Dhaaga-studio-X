import mongoose from 'mongoose';
import Complaint from '../models/Complaint.js';
import Order from '../models/Order.js';
import StoreSettings from '../models/StoreSettings.js';
import {
  isEmailConfigured,
  isReservedExampleEmailAddress,
  logEmailError,
  sendAdminComplaintEmail,
  sendComplaintAcknowledgementEmail,
  sendComplaintReplyEmail,
} from '../services/emailService.js';

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const readComplaint = (body = {}) => {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const phoneNumber = typeof input.phoneNumber === 'string' ? input.phoneNumber.trim() : '';
  const orderNumber = typeof input.orderNumber === 'string' ? input.orderNumber.trim() : '';
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const message = typeof input.message === 'string' ? input.message.trim() : '';

  if (name.length < 2 || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) {
    return { error: 'Enter your name using 2 to 100 characters.' };
  }
  if (email.length > 254 || !isValidEmail(email)) {
    return { error: 'Enter a valid email address so our team can reply.' };
  }
  if (phoneNumber && !/^[+()\d.\-\s]{7,30}$/.test(phoneNumber)) {
    return { error: 'Enter a valid phone number or leave it empty.' };
  }
  if (orderNumber.length > 80) {
    return { error: 'Order reference must be 80 characters or fewer.' };
  }
  if (subject.length < 3 || subject.length > 140 || /[\u0000-\u001f\u007f]/.test(subject)) {
    return { error: 'Enter a subject using 3 to 140 characters.' };
  }
  if (message.length < 10 || message.length > 5000) {
    return { error: 'Write your message using 10 to 5000 characters.' };
  }
  return { value: { name, email, phoneNumber, orderNumber, subject, message } };
};

const findAdminRecipient = async () => {
  let contactEmail = '';
  try {
    const settings = await StoreSettings.findOne({ key: 'contact' }).select('contactEmail').lean();
    contactEmail = settings?.contactEmail?.trim().toLowerCase() || '';
  } catch (error) {
    logEmailError('Unable to load the complaint notification recipient', error);
  }
  const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || '';
  return [contactEmail, configuredAdminEmail].find((email) => (
    email && isValidEmail(email) && !isReservedExampleEmailAddress(email)
  )) || '';
};

const attemptEmail = async (context, send) => {
  if (!isEmailConfigured()) {
    console.error(`${context}: SMTP email delivery is not configured.`);
    return false;
  }
  try {
    await send();
    return true;
  } catch (error) {
    logEmailError(context, error);
    return false;
  }
};

const populateComplaintAdmins = (query) => query
  .populate('acceptedBy', 'name email')
  .populate('resolvedBy', 'name email')
  .populate('replies.admin', 'name email');

const populateComplaintAdminDocument = async (complaint) => {
  await complaint.populate('acceptedBy', 'name email');
  await complaint.populate('resolvedBy', 'name email');
  await complaint.populate('replies.admin', 'name email');
  return complaint;
};

export const submitComplaint = async (req, res, next) => {
  const result = readComplaint(req.body);
  if (result.error) return res.status(400).json({ message: result.error });

  try {
    const relatedOrder = result.value.orderNumber
      ? await Order.findOne({ orderNumber: result.value.orderNumber }).select('items.seller').lean()
      : null;
    const sellers = [...new Set((relatedOrder?.items || [])
      .map((item) => item.seller?.toString())
      .filter(Boolean))];
    const complaint = await Complaint.create({ ...result.value, sellers });
    const adminRecipient = await findAdminRecipient();
    const [adminEmailSent, acknowledgementEmailSent] = await Promise.all([
      adminRecipient
        ? attemptEmail(`Admin complaint notification failed for ${complaint._id}`, () => (
          sendAdminComplaintEmail({ complaint, recipient: adminRecipient })
        ))
        : Promise.resolve(false),
      !isReservedExampleEmailAddress(complaint.email)
        ? attemptEmail(`Customer complaint acknowledgement failed for ${complaint._id}`, () => (
          sendComplaintAcknowledgementEmail(complaint)
        ))
        : Promise.resolve(false),
    ]);

    if (!adminRecipient) {
      console.error(`Complaint ${complaint._id} has no configured administrator email recipient.`);
    }
    if (isReservedExampleEmailAddress(complaint.email)) {
      console.error(`Complaint ${complaint._id} acknowledgement was not sent to a reserved example address.`);
    }

    complaint.adminEmailSent = adminEmailSent;
    complaint.acknowledgementEmailSent = acknowledgementEmailSent;
    await complaint.save();

    const emailNotificationsSent = adminEmailSent && acknowledgementEmailSent;
    return res.status(201).json({
      message: emailNotificationsSent
        ? 'Your complaint has been received. A confirmation email has been sent to your inbox.'
        : 'Your complaint has been saved. Email notification could not be completed, but our team can review it in the dashboard.',
      notifications: { adminEmailSent, acknowledgementEmailSent },
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminComplaints = async (_req, res, next) => {
  try {
    const complaints = await populateComplaintAdmins(
      Complaint.find().sort({ createdAt: -1 }).limit(500),
    ).lean();
    return res.status(200).json(complaints);
  } catch (error) {
    return next(error);
  }
};

export const getAdminComplaintCount = async (_req, res, next) => {
  try {
    const count = await Complaint.countDocuments({ status: 'received' });
    return res.status(200).json({ count });
  } catch (error) {
    return next(error);
  }
};

export const updateComplaintStatus = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Select a valid complaint.' });
  }
  const status = req.body?.status;
  if (!['in_progress', 'resolved'].includes(status)) {
    return res.status(400).json({ message: 'Choose a valid complaint status.' });
  }

  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: 'This complaint could not be found.' });

    complaint.status = status;
    if (status === 'in_progress') {
      complaint.acceptedAt ||= new Date();
      complaint.acceptedBy ||= req.user._id;
      complaint.resolvedAt = null;
      complaint.resolvedBy = null;
    } else {
      complaint.resolvedAt = new Date();
      complaint.resolvedBy = req.user._id;
    }
    await complaint.save();
    await populateComplaintAdminDocument(complaint);
    return res.status(200).json({
      message: status === 'in_progress' ? 'Complaint accepted and marked in progress.' : 'Complaint marked as resolved.',
      complaint,
    });
  } catch (error) {
    return next(error);
  }
};

export const sendComplaintReply = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Select a valid complaint.' });
  }
  const reply = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (reply.length < 3 || reply.length > 5000) {
    return res.status(400).json({ message: 'Write a reply using 3 to 5000 characters.' });
  }

  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: 'This complaint could not be found.' });

    complaint.replies.push({ message: reply, admin: req.user._id });
    complaint.status = 'in_progress';
    complaint.acceptedAt ||= new Date();
    complaint.acceptedBy ||= req.user._id;
    complaint.resolvedAt = null;
    complaint.resolvedBy = null;
    await complaint.save();

    const replyRecord = complaint.replies[complaint.replies.length - 1];
    const replyEmailSent = !isReservedExampleEmailAddress(complaint.email)
      && await attemptEmail(`Complaint reply email failed for ${complaint._id}`, () => (
        sendComplaintReplyEmail({ complaint, reply })
      ));

    if (isReservedExampleEmailAddress(complaint.email)) {
      console.error(`Complaint ${complaint._id} reply was not sent to a reserved example address.`);
    }
    replyRecord.emailSent = replyEmailSent;
    if (replyEmailSent) {
      complaint.status = 'resolved';
      complaint.resolvedAt = new Date();
      complaint.resolvedBy = req.user._id;
    }
    await complaint.save();
    await populateComplaintAdminDocument(complaint);
    return res.status(200).json({
      message: replyEmailSent
        ? 'Reply sent to the customer and complaint marked as resolved.'
        : 'Reply was saved, but the email could not be delivered. Check SMTP settings and try again.',
      replyEmailSent,
      complaint,
    });
  } catch (error) {
    return next(error);
  }
};
