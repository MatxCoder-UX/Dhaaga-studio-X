export const formatPrice = (amount, currency = 'PKR') => new Intl.NumberFormat(
  currency === 'PKR' ? 'en-PK' : 'en-US',
  {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  },
).format(amount || 0)
