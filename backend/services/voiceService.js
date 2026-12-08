import twilio from 'twilio';

const isE164PhoneNumber = (phoneNumber) => /^\+[1-9]\d{7,14}$/.test(phoneNumber || '');

export const isVoiceConfigured = () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const fromNumber = process.env.TWILIO_PHONE_NUMBER?.trim() || '';
  return /^AC[a-f\d]{32}$/i.test(accountSid)
    && /^[a-f\d]{32}$/i.test(authToken)
    && isE164PhoneNumber(fromNumber);
};

export const placeRegistrationCall = async ({ phoneNumber, code }) => {
  if (!isVoiceConfigured()) {
    throw new Error('Twilio voice calling is not configured.');
  }
  if (!isE164PhoneNumber(phoneNumber) || !/^\d{6}$/.test(code)) {
    throw new Error('A valid phone number and verification code are required.');
  }

  const client = twilio(
    process.env.TWILIO_ACCOUNT_SID.trim(),
    process.env.TWILIO_AUTH_TOKEN.trim(),
  );
  const spokenCode = code.split('').join(', ');
  const speech = `Your Dhaaga Studio verification code is ${spokenCode}. I repeat, ${spokenCode}. It expires in three minutes.`;

  await client.calls.create({
    to: phoneNumber,
    from: process.env.TWILIO_PHONE_NUMBER.trim(),
    twiml: `<Response><Say voice="alice" language="en-US">${speech}</Say></Response>`,
  });
};
