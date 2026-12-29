export const getInitialSellerApprovalStatus = (accountType) => (
  accountType === 'seller' ? 'approved' : undefined
)

export const getSellerSignInError = (user) => {
  if (user.accountType !== 'seller' || user.sellerApprovalStatus !== 'rejected') return ''
  return `Your seller account was rejected.${user.sellerRejectionReason ? ` Reason: ${user.sellerRejectionReason}` : ''}`
}
