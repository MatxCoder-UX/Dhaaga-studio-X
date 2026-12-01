export const getWhatsAppUrl = (phoneNumber) => {
  let digits = typeof phoneNumber === 'string' ? phoneNumber.replace(/\D/g, '') : ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (/^03\d{9}$/.test(digits)) digits = `92${digits.slice(1)}`
  else if (/^9203\d{9}$/.test(digits)) digits = `92${digits.slice(3)}`
  return digits ? `https://wa.me/${digits}` : ''
}
