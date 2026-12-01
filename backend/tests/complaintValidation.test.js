import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import test from 'node:test';
import Complaint from '../models/Complaint.js';
import { readComplaint, updateComplaintStatus } from '../controllers/complaintController.js';

const validComplaint = {
  name: '  Ayesha Khan  ',
  email: '  AYESHA@example.org  ',
  phoneNumber: '+92 300 1234567',
  orderNumber: 'DS-1048',
  subject: 'Missing item',
  message: 'One item from my order was missing.',
};

test('normalizes valid complaint contact details before saving', () => {
  const result = readComplaint(validComplaint);
  assert.deepEqual(result.value, {
    name: 'Ayesha Khan',
    email: 'ayesha@example.org',
    phoneNumber: '+92 300 1234567',
    orderNumber: 'DS-1048',
    subject: 'Missing item',
    message: 'One item from my order was missing.',
  });
});

test('rejects invalid addresses, header newlines, and short complaint messages', () => {
  assert.match(readComplaint({ ...validComplaint, email: 'not-an-email' }).error, /valid email/i);
  assert.match(readComplaint({ ...validComplaint, subject: 'Hello\r\nBcc: other@example.org' }).error, /subject/i);
  assert.match(readComplaint({ ...validComplaint, message: 'Too short' }).error, /10 to 5000/i);
});

test('rejects control characters in customer names', () => {
  assert.match(readComplaint({ ...validComplaint, name: 'Ayesha\nBcc: someone@example.org' }).error, /name/i);
});

test('accepts a complaint and awaits each document population before responding', async () => {
  const originalFindById = Complaint.findById;
  const populatedPaths = [];
  const complaint = {
    status: 'received',
    acceptedAt: null,
    acceptedBy: null,
    resolvedAt: null,
    resolvedBy: null,
    async save() {},
    populate(path) {
      populatedPaths.push(path);
      return Promise.resolve(this);
    },
  };
  const response = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let forwardedError;

  try {
    Complaint.findById = async () => complaint;
    await updateComplaintStatus(
      {
        params: { id: new mongoose.Types.ObjectId().toString() },
        body: { status: 'in_progress' },
        user: { _id: new mongoose.Types.ObjectId() },
      },
      response,
      (error) => { forwardedError = error; },
    );
  } finally {
    Complaint.findById = originalFindById;
  }

  assert.equal(forwardedError, undefined);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.message, 'Complaint accepted and marked in progress.');
  assert.deepEqual(populatedPaths, ['acceptedBy', 'resolvedBy', 'replies.admin']);
});
