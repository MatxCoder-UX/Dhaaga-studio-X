import CookieConsent from '../models/CookieConsent.js';
import { parseCookieConsent } from '../services/cookieConsent.js';

export const recordCookieConsent = async (req, res, next) => {
  const parsed = parseCookieConsent(req.body);
  if (parsed.error) return res.status(parsed.status).json({ message: parsed.error });

  const { visitorHash, choice, policyVersion } = parsed.value;
  const update = { choice, policyVersion, decidedAt: new Date() };
  try {
    try {
      await CookieConsent.findOneAndUpdate(
        { visitorHash },
        { $set: update, $setOnInsert: { visitorHash } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      const updated = await CookieConsent.findOneAndUpdate(
        { visitorHash },
        { $set: update },
        { new: true, runValidators: true },
      );
      if (!updated) throw error;
    }
    return res.status(200).json({ message: 'Your cookie preference has been saved.' });
  } catch (error) {
    return next(error);
  }
};

export const getCookieConsentReport = async (_req, res, next) => {
  try {
    const [choiceTotals, recentChoices] = await Promise.all([
      CookieConsent.aggregate([
        { $group: { _id: '$choice', count: { $sum: 1 }, latestDecisionAt: { $max: '$decidedAt' } } },
      ]),
      CookieConsent.find()
        .select('choice policyVersion decidedAt')
        .sort({ decidedAt: -1 })
        .limit(20)
        .lean(),
    ]);

    const counts = { accepted: 0, denied: 0 };
    let latestDecisionAt = null;
    for (const item of choiceTotals) {
      if (Object.prototype.hasOwnProperty.call(counts, item._id)) counts[item._id] = item.count;
      if (item.latestDecisionAt && (!latestDecisionAt || item.latestDecisionAt > latestDecisionAt)) {
        latestDecisionAt = item.latestDecisionAt;
      }
    }
    const total = counts.accepted + counts.denied;
    return res.status(200).json({
      total,
      accepted: counts.accepted,
      denied: counts.denied,
      acceptanceRate: total ? Math.round((counts.accepted / total) * 100) : 0,
      latestDecisionAt,
      recentChoices,
    });
  } catch (error) {
    return next(error);
  }
};
