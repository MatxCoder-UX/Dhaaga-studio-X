import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getInitialSellerApprovalStatus,
  getSellerSignInError,
} from '../services/sellerAccountAccess.js'

test('new seller registrations start approved without admin review', () => {
  assert.equal(getInitialSellerApprovalStatus('seller'), 'approved')
  assert.equal(getInitialSellerApprovalStatus('customer'), undefined)
})

test('pending seller accounts can sign in without an administrator approval', () => {
  assert.equal(getSellerSignInError({
    accountType: 'seller',
    sellerApprovalStatus: 'pending',
  }), '')
})

test('explicitly rejected seller accounts remain blocked with their reason', () => {
  assert.equal(getSellerSignInError({
    accountType: 'seller',
    sellerApprovalStatus: 'rejected',
    sellerRejectionReason: 'Missing business details.',
  }), 'Your seller account was rejected. Reason: Missing business details.')
})

test('customer sign-in does not depend on seller approval state', () => {
  assert.equal(getSellerSignInError({
    accountType: 'customer',
    sellerApprovalStatus: 'rejected',
  }), '')
})
