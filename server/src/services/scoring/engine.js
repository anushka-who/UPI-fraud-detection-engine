export const MAX_SCORE = 100;

/** Map a 0-100 score to a decision using the configured thresholds. */
export function decideStatus(score, thresholds) {
  if (score >= thresholds.blockedFrom) return 'blocked';
  if (score >= thresholds.flaggedFrom) return 'flagged';
  return 'approved';
}

/**
 * Pure scoring core: depends only on (txn, ctx, rule configs, thresholds), so the same function
 * serves live traffic, unit tests (fake ctx) and offline re-evaluation.
 *
 * @param txn        { payerUpi, payeeUpi, amount, timestamp, channel, deviceId, city, ... }
 * @param opts.ctx   query interface, see context.js
 * @param opts.rules [{ impl, weight, params, enabled }]
 * @param opts.thresholds { flaggedFrom, blockedFrom }
 * @returns {{ riskScore, status, triggeredRules }}
 */
export async function scoreTransaction(txn, { ctx, rules, thresholds }) {
  const active = rules.filter((r) => r.enabled);
  const results = await Promise.all(
    active.map((r) => r.impl.evaluate(txn, ctx, { weight: r.weight, params: r.params ?? {} })),
  );
  const triggeredRules = results.filter(Boolean);
  const raw = triggeredRules.reduce((sum, r) => sum + r.weight, 0);
  const riskScore = Math.min(MAX_SCORE, raw);
  return { riskScore, status: decideStatus(riskScore, thresholds), triggeredRules };
}
