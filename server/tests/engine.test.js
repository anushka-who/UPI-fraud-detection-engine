import { describe, it, expect } from 'vitest';
import { scoreTransaction, decideStatus } from '../src/services/scoring/engine.js';
import { ALL_RULES, RULES_BY_KEY } from '../src/services/scoring/rules/index.js';
import { makeCtx, makeTxn } from './helpers/fakeContext.js';

const thresholds = { flaggedFrom: 40, blockedFrom: 70 };
const allRules = (overrides = {}) =>
  ALL_RULES.map((impl) => ({
    impl,
    weight: impl.defaults.weight,
    params: impl.defaults.params,
    enabled: true,
    ...(overrides[impl.key] ?? {}),
  }));

describe('decideStatus', () => {
  it('uses < 40 approved, 40-69 flagged, >= 70 blocked', () => {
    expect(decideStatus(0, thresholds)).toBe('approved');
    expect(decideStatus(39, thresholds)).toBe('approved');
    expect(decideStatus(40, thresholds)).toBe('flagged');
    expect(decideStatus(69, thresholds)).toBe('flagged');
    expect(decideStatus(70, thresholds)).toBe('blocked');
    expect(decideStatus(100, thresholds)).toBe('blocked');
  });
  it('honours custom thresholds', () => {
    expect(decideStatus(55, { flaggedFrom: 50, blockedFrom: 60 })).toBe('flagged');
  });
});

describe('scoreTransaction', () => {
  const ctx = makeCtx({ accounts: { 'rahul.k@okaxis': { avgTxnAmount: 400, txnCount: 50 } } });

  it('approves a normal payment with no rules fired', async () => {
    const res = await scoreTransaction(makeTxn(), { ctx, rules: allRules(), thresholds });
    expect(res).toEqual({ riskScore: 0, status: 'approved', triggeredRules: [] });
  });

  it('sums fired weights, lists them with details, and decides the status', async () => {
    // 15000 at a new device (+30) to a new payee (+20) and > 5x average (+30) = 80 -> blocked
    const txn = makeTxn({ amount: 15000, deviceId: 'dev-new' });
    const res = await scoreTransaction(txn, { ctx, rules: allRules(), thresholds });
    expect(res.triggeredRules.map((r) => r.key).sort()).toEqual([
      'high_amount',
      'new_device_high_amount',
      'new_payee_high_amount',
    ]);
    expect(res.riskScore).toBe(80);
    expect(res.status).toBe('blocked');
    for (const r of res.triggeredRules) expect(r.detail).toBeTruthy();
  });

  it('caps the score at 100', async () => {
    const heavy = allRules({
      high_amount: { weight: 60 },
      new_device_high_amount: { weight: 60 },
    });
    const res = await scoreTransaction(makeTxn({ amount: 15000, deviceId: 'dev-new' }), {
      ctx,
      rules: heavy,
      thresholds,
    });
    expect(res.riskScore).toBe(100);
  });

  it('skips disabled rules and respects edited weights', async () => {
    const rules = allRules({
      new_device_high_amount: { enabled: false },
      new_payee_high_amount: { weight: 5 },
    });
    const res = await scoreTransaction(makeTxn({ amount: 15000, deviceId: 'dev-new' }), {
      ctx,
      rules,
      thresholds,
    });
    expect(res.triggeredRules.map((r) => r.key)).not.toContain('new_device_high_amount');
    expect(res.triggeredRules.find((r) => r.key === 'new_payee_high_amount').weight).toBe(5);
    expect(res.riskScore).toBe(35); // high_amount 30 + new_payee 5
    expect(res.status).toBe('approved');
  });

  it('is deterministic: same inputs give the same result', async () => {
    const txn = makeTxn({ amount: 15000, deviceId: 'dev-new' });
    const a = await scoreTransaction(txn, { ctx, rules: allRules(), thresholds });
    const b = await scoreTransaction(txn, { ctx, rules: allRules(), thresholds });
    expect(a).toEqual(b);
  });

  it('every default rule key is known to the registry', () => {
    for (const r of allRules()) expect(RULES_BY_KEY[r.impl.key]).toBe(r.impl);
  });
});
