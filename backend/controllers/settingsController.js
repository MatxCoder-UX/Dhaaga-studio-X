import StoreSettings from '../models/StoreSettings.js';

const emptyContactSettings = {
  contactEmail: '',
  phoneNumber: '',
  whatsappNumber: '',
  tiktokUrl: '',
  instagramUrl: '',
  easypaisaAccountName: '',
  easypaisaAccountNumber: '',
  jazzcashAccountName: '',
  jazzcashAccountNumber: '',
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
  bankIban: '',
};

const publicSettings = (settings = {}) => Object.fromEntries(
  Object.keys(emptyContactSettings).map((field) => [field, settings?.[field] || '']),
);

const isValidProfileUrl = (value, host) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === host || url.hostname === `www.${host}`)
      && url.pathname.length > 1;
  } catch {
    return false;
  }
};

const readContactSettings = (body = {}) => {
  const contactEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase() : '';
  const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  const whatsappNumber = typeof body.whatsappNumber === 'string' ? body.whatsappNumber.trim() : '';
  const tiktokUrl = typeof body.tiktokUrl === 'string' ? body.tiktokUrl.trim() : '';
  const instagramUrl = typeof body.instagramUrl === 'string' ? body.instagramUrl.trim() : '';
  const easypaisaAccountName = typeof body.easypaisaAccountName === 'string' ? body.easypaisaAccountName.trim() : '';
  const easypaisaAccountNumber = typeof body.easypaisaAccountNumber === 'string' ? body.easypaisaAccountNumber.trim() : '';
  const jazzcashAccountName = typeof body.jazzcashAccountName === 'string' ? body.jazzcashAccountName.trim() : '';
  const jazzcashAccountNumber = typeof body.jazzcashAccountNumber === 'string' ? body.jazzcashAccountNumber.trim() : '';
  const bankName = typeof body.bankName === 'string' ? body.bankName.trim() : '';
  const bankAccountName = typeof body.bankAccountName === 'string' ? body.bankAccountName.trim() : '';
  const bankAccountNumber = typeof body.bankAccountNumber === 'string' ? body.bankAccountNumber.trim() : '';
  const bankIban = typeof body.bankIban === 'string' ? body.bankIban.trim().replace(/\s/g, '').toUpperCase() : '';

  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { error: 'Enter a valid contact email address.' };
  }
  if (phoneNumber && !/^[+()\d.\-\s]{7,30}$/.test(phoneNumber)) {
    return { error: 'Enter a valid contact phone number.' };
  }
  if (whatsappNumber && !/^[+()\d.\-\s]{7,30}$/.test(whatsappNumber)) {
    return { error: 'Enter a valid WhatsApp number with country code.' };
  }
  if (!isValidProfileUrl(tiktokUrl, 'tiktok.com')) {
    return { error: 'Enter a secure TikTok profile URL.' };
  }
  if (!isValidProfileUrl(instagramUrl, 'instagram.com')) {
    return { error: 'Enter a secure Instagram profile URL.' };
  }
  const validWalletAccount = (name, number) =>
    (!name && !number)
    || Boolean(name && name.length <= 100 && /^[+()\d.\-\s]{8,30}$/.test(number));
  if (!validWalletAccount(easypaisaAccountName, easypaisaAccountNumber)) {
    return { error: 'Enter both a valid Easypaisa account name and number, or leave both empty.' };
  }
  if (!validWalletAccount(jazzcashAccountName, jazzcashAccountNumber)) {
    return { error: 'Enter both a valid JazzCash account name and number, or leave both empty.' };
  }
  const hasBankDetails = bankName || bankAccountName || bankAccountNumber || bankIban;
  if (
    hasBankDetails
    && (!bankName || !bankAccountName || !bankAccountNumber || bankName.length > 100
      || bankAccountName.length > 100 || !/^[A-Za-z0-9\s./-]{6,34}$/.test(bankAccountNumber)
      || bankIban && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(bankIban))
  ) {
    return { error: 'Enter a bank name, account name, valid account number, and a valid IBAN if supplied.' };
  }
  return {
    value: {
      contactEmail,
      phoneNumber,
      whatsappNumber,
      tiktokUrl,
      instagramUrl,
      easypaisaAccountName,
      easypaisaAccountNumber,
      jazzcashAccountName,
      jazzcashAccountNumber,
      bankName,
      bankAccountName,
      bankAccountNumber,
      bankIban,
    },
  };
};

export const getContactSettings = async (_req, res, next) => {
  try {
    const settings = await StoreSettings.findOne({ key: 'contact' }).lean();
    return res.status(200).json({ settings: publicSettings(settings) });
  } catch (error) {
    return next(error);
  }
};

export const updateContactSettings = async (req, res, next) => {
  try {
    const result = readContactSettings(req.body);
    if (result.error) return res.status(400).json({ message: result.error });

    const settings = await StoreSettings.findOneAndUpdate(
      { key: 'contact' },
      { $set: result.value },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    return res.status(200).json({
      message: 'Store contact and payment details saved successfully.',
      settings: publicSettings(settings),
    });
  } catch (error) {
    return next(error);
  }
};
