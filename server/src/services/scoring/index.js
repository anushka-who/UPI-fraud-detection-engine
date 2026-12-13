import { Rule, Setting, DEFAULT_SETTINGS } from '../../models/index.js';
import { RULES_BY_KEY } from './rules/index.js';
import { scoreTransaction } from './engine.js';
import { createDbContext } from './context.js';

export { scoreTransaction, decideStatus } from './engine.js';
export { ALL_RULES, RULES_BY_KEY } from './rules/index.js';
export { createDbContext } from './context.js';

// Rules and thresholds change rarely but are read on every txn, so cache them briefly.
// Admin edits call invalidateScoringConfig() so changes apply immediately.
const CACHE_MS = 10_000;
let cache = null;

export function invalidateScoringConfig() {
  cache = null;
}

export async function loadScoringConfig() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const [ruleDocs, setting] = await Promise.all([
    Rule.find().lean(),
    Setting.findOne({ key: 'global' }).lean(),
  ]);
  const rules = ruleDocs
    .filter((d) => RULES_BY_KEY[d.key]) // ignore rows for rules this build does not know
    .map((d) => ({
      impl: RULES_BY_KEY[d.key],
      weight: d.weight,
      params: d.params,
      enabled: d.enabled,
    }));
  const thresholds = {
    flaggedFrom: setting?.flaggedFrom ?? DEFAULT_SETTINGS.flaggedFrom,
    blockedFrom: setting?.blockedFrom ?? DEFAULT_SETTINGS.blockedFrom,
  };
  cache = { at: Date.now(), value: { rules, thresholds } };
  return cache.value;
}

/** Convenience wrapper: score one txn against the live DB configuration. */
export async function scoreWithDb(txn) {
  const { rules, thresholds } = await loadScoringConfig();
  return scoreTransaction(txn, { ctx: createDbContext(), rules, thresholds });
}
