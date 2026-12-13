import { Rule, Setting, DEFAULT_SETTINGS } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { RULES_BY_KEY, invalidateScoringConfig } from '../services/scoring/index.js';

export async function listRules(_req, res) {
  const rules = await Rule.find().sort({ key: 1 }).select('-__v').lean();
  res.json({ items: rules });
}

export async function updateRule(req, res) {
  const { key } = req.valid.params;
  const { weight, enabled, params } = req.valid.body;
  const rule = await Rule.findOne({ key });
  if (!rule) throw new HttpError(404, 'NOT_FOUND', 'Rule not found');

  if (params) {
    // Only known threshold names may be edited, so a typo cannot silently disable a rule.
    const known = Object.keys(RULES_BY_KEY[key].defaults.params);
    const unknown = Object.keys(params).filter((k) => !known.includes(k));
    if (unknown.length) {
      throw new HttpError(400, 'VALIDATION_ERROR', `Unknown parameter(s): ${unknown.join(', ')}`, {
        allowed: known,
      });
    }
    rule.params = { ...rule.params, ...params };
    rule.markModified('params');
  }
  if (weight !== undefined) rule.weight = weight;
  if (enabled !== undefined) rule.enabled = enabled;
  await rule.save();
  invalidateScoringConfig();
  res.json({ rule: rule.toObject() });
}

export async function getSettings(_req, res) {
  const s = await Setting.findOne({ key: 'global' }).lean();
  res.json({
    settings: {
      flaggedFrom: s?.flaggedFrom ?? DEFAULT_SETTINGS.flaggedFrom,
      blockedFrom: s?.blockedFrom ?? DEFAULT_SETTINGS.blockedFrom,
    },
  });
}

export async function putSettings(req, res) {
  const { flaggedFrom, blockedFrom } = req.valid.body;
  await Setting.updateOne(
    { key: 'global' },
    { $set: { flaggedFrom, blockedFrom } },
    { upsert: true },
  );
  invalidateScoringConfig();
  res.json({ settings: { flaggedFrom, blockedFrom } });
}
