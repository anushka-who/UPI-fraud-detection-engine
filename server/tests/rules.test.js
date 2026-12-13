import { describe, it, expect } from 'vitest';
import { ALL_RULES, RULES_BY_KEY } from '../src/services/scoring/rules/index.js';
import { makeCtx, makeTxn, minutesAgo, NOW } from './helpers/fakeContext.js';

const cfg = (key, overrides = {}) => {
  const { weight, params } = RULES_BY_KEY[key].defaults;
  return { weight, params: { ...params, ...overrides } };
};
const run = (key, txn, ctx = makeCtx(), overrides) =>
  RULES_BY_KEY[key].evaluate(txn, ctx, cfg(key, overrides));

// Build n earlier payer txns spread over the last `spanMin` minutes.
const history = (n, spanMin, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({
    payerUpi: 'rahul.k@okaxis',
    payeeUpi: `payee${i}@oksbi`,
    amount: 300,
    timestamp: minutesAgo(1 + (i * (spanMin - 2)) / Math.max(n, 1)),
    channel: 'p2p',
    city: 'Bengaluru',
    ...extra,
  }));

describe('rule registry', () => {
  it('has the 11 starter rules with unique keys and sane defaults', () => {
    expect(ALL_RULES).toHaveLength(11);
    expect(new Set(ALL_RULES.map((r) => r.key)).size).toBe(11);
    for (const r of ALL_RULES) {
      expect(r.defaults.weight).toBeGreaterThanOrEqual(1);
      expect(r.defaults.weight).toBeLessThanOrEqual(100);
      expect(typeof r.evaluate).toBe('function');
    }
  });
});

describe('velocity_payer', () => {
  it('fires when the payer exceeds N txns in the window (this txn counts)', async () => {
    const ctx = makeCtx({ txns: history(5, 10) }); // 5 earlier + this = 6 > 5
    const r = await run('velocity_payer', makeTxn(), ctx);
    expect(r).toMatchObject({ key: 'velocity_payer', weight: 25 });
    expect(r.detail).toContain('6 transactions');
  });
  it('does not fire at exactly N txns, or when older txns fall outside the window', async () => {
    expect(await run('velocity_payer', makeTxn(), makeCtx({ txns: history(4, 10) }))).toBeNull();
    const old = history(8, 10).map((t) => ({ ...t, timestamp: minutesAgo(30) }));
    expect(await run('velocity_payer', makeTxn(), makeCtx({ txns: old }))).toBeNull();
  });
});

describe('high_amount', () => {
  const accounts = { 'rahul.k@okaxis': { avgTxnAmount: 400, txnCount: 50 } };
  it('fires above the absolute limit', async () => {
    const r = await run('high_amount', makeTxn({ amount: 60000 }));
    expect(r?.key).toBe('high_amount');
  });
  it('fires when more than 5x the payer average (and above the relative floor)', async () => {
    const r = await run('high_amount', makeTxn({ amount: 2500 }), makeCtx({ accounts }));
    expect(r?.detail).toMatch(/6\.3x/);
  });
  it('does not fire for normal amounts, tiny amounts, or thin history', async () => {
    expect(await run('high_amount', makeTxn({ amount: 1500 }), makeCtx({ accounts }))).toBeNull();
    const cheap = { 'rahul.k@okaxis': { avgTxnAmount: 20, txnCount: 50 } };
    expect(
      await run('high_amount', makeTxn({ amount: 500 }), makeCtx({ accounts: cheap })),
    ).toBeNull();
    const thin = { 'rahul.k@okaxis': { avgTxnAmount: 400, txnCount: 2 } };
    expect(
      await run('high_amount', makeTxn({ amount: 9000 }), makeCtx({ accounts: thin })),
    ).toBeNull();
    expect(await run('high_amount', makeTxn({ amount: 9000 }), makeCtx())).toBeNull();
  });
});

describe('new_device_high_amount', () => {
  it('fires for an unseen device above the threshold', async () => {
    const r = await run('new_device_high_amount', makeTxn({ amount: 15000, deviceId: 'dev-new' }));
    expect(r?.weight).toBe(30);
  });
  it('does not fire for a known device or a small amount', async () => {
    const ctx = makeCtx({ devices: [{ upiId: 'rahul.k@okaxis', deviceId: 'dev-known' }] });
    expect(await run('new_device_high_amount', makeTxn({ amount: 15000 }), ctx)).toBeNull();
    expect(
      await run('new_device_high_amount', makeTxn({ amount: 9000, deviceId: 'dev-new' })),
    ).toBeNull();
  });
});

describe('new_payee_high_amount', () => {
  it('fires on a first payment above the threshold', async () => {
    const r = await run('new_payee_high_amount', makeTxn({ amount: 12000 }));
    expect(r?.weight).toBe(20);
  });
  it('does not fire if the payee was paid before, or the amount is small', async () => {
    const ctx = makeCtx({
      txns: [
        {
          payerUpi: 'rahul.k@okaxis',
          payeeUpi: 'priya.s@oksbi',
          amount: 100,
          timestamp: minutesAgo(5000),
        },
      ],
    });
    expect(await run('new_payee_high_amount', makeTxn({ amount: 12000 }), ctx)).toBeNull();
    expect(await run('new_payee_high_amount', makeTxn({ amount: 5000 }))).toBeNull();
  });
});

describe('odd_hours', () => {
  // 21:00 UTC = 02:30 IST next day
  const night = new Date('2026-06-14T21:00:00.000Z');
  it('fires for a large payment between 01:00 and 04:00 IST', async () => {
    const r = await run('odd_hours', makeTxn({ amount: 20000, timestamp: night }));
    expect(r?.detail).toContain('02:xx IST');
  });
  it('does not fire in the daytime, at the 04:00 boundary, or for small amounts', async () => {
    expect(await run('odd_hours', makeTxn({ amount: 20000 }))).toBeNull();
    const boundary = new Date('2026-06-14T22:30:00.000Z'); // 04:00 IST exactly
    expect(await run('odd_hours', makeTxn({ amount: 20000, timestamp: boundary }))).toBeNull();
    expect(await run('odd_hours', makeTxn({ amount: 500, timestamp: night }))).toBeNull();
  });
});

describe('fan_out', () => {
  it('fires when a payer pays more than 5 unique payees in 30 min', async () => {
    const ctx = makeCtx({ txns: history(5, 30) }); // 5 payees + this one = 6
    const r = await run('fan_out', makeTxn(), ctx);
    expect(r?.detail).toContain('6 unique payees');
  });
  it('does not fire for repeat payments to the same payee or <= 5 payees', async () => {
    const same = history(8, 30).map((t) => ({ ...t, payeeUpi: 'priya.s@oksbi' }));
    expect(await run('fan_out', makeTxn(), makeCtx({ txns: same }))).toBeNull();
    expect(await run('fan_out', makeTxn(), makeCtx({ txns: history(4, 30) }))).toBeNull();
  });
});

describe('fan_in_mule', () => {
  const inbound = (n, extra = {}) =>
    Array.from({ length: n }, (_, i) => ({
      payerUpi: `victim${i}@oksbi`,
      payeeUpi: 'priya.s@oksbi',
      amount: 2000,
      timestamp: minutesAgo(5 + i),
      ...extra,
    }));
  it('fires when a personal payee gets money from more than 8 unique payers in 60 min', async () => {
    const ctx = makeCtx({ txns: inbound(8) }); // 8 + this payer = 9
    const r = await run('fan_in_mule', makeTxn(), ctx);
    expect(r?.weight).toBe(35);
  });
  it('does not fire for merchants or for <= 8 payers', async () => {
    const merchant = makeCtx({
      txns: inbound(20),
      accounts: { 'priya.s@oksbi': { accountType: 'merchant' } },
    });
    expect(await run('fan_in_mule', makeTxn(), merchant)).toBeNull();
    expect(await run('fan_in_mule', makeTxn(), makeCtx({ txns: inbound(7) }))).toBeNull();
  });
});

describe('structuring', () => {
  const justUnder = (n) =>
    Array.from({ length: n }, (_, i) => ({
      payerUpi: 'rahul.k@okaxis',
      payeeUpi: `p${i}@oksbi`,
      amount: 48000 + i * 100,
      timestamp: minutesAgo(10 + i * 5),
    }));
  it('fires on the 3rd near-limit payment inside an hour', async () => {
    const r = await run('structuring', makeTxn({ amount: 49000 }), makeCtx({ txns: justUnder(2) }));
    expect(r?.detail).toContain('3 payments');
  });
  it('does not fire for only 2, for out-of-band amounts, or for a small current txn', async () => {
    expect(
      await run('structuring', makeTxn({ amount: 49000 }), makeCtx({ txns: justUnder(1) })),
    ).toBeNull();
    expect(
      await run('structuring', makeTxn({ amount: 20000 }), makeCtx({ txns: justUnder(5) })),
    ).toBeNull();
    expect(
      await run('structuring', makeTxn({ amount: 500 }), makeCtx({ txns: justUnder(5) })),
    ).toBeNull();
  });
});

describe('geo_impossible', () => {
  const inMumbai = (m) => [
    {
      payerUpi: 'rahul.k@okaxis',
      payeeUpi: 'x@oksbi',
      amount: 100,
      timestamp: minutesAgo(m),
      city: 'Mumbai',
    },
  ];
  it('fires when the city differs from a txn within 30 min', async () => {
    const r = await run('geo_impossible', makeTxn(), makeCtx({ txns: inMumbai(10) }));
    expect(r?.detail).toBe('Payer was in Mumbai 10 min ago, now in Bengaluru');
  });
  it('does not fire for the same city, an old txn, or a missing city', async () => {
    const same = inMumbai(10).map((t) => ({ ...t, city: 'Bengaluru' }));
    expect(await run('geo_impossible', makeTxn(), makeCtx({ txns: same }))).toBeNull();
    expect(await run('geo_impossible', makeTxn(), makeCtx({ txns: inMumbai(90) }))).toBeNull();
    expect(
      await run('geo_impossible', makeTxn({ city: undefined }), makeCtx({ txns: inMumbai(10) })),
    ).toBeNull();
  });
});

describe('collect_abuse', () => {
  const collects = (n) =>
    Array.from({ length: n }, (_, i) => ({
      payerUpi: 'rahul.k@okaxis',
      payeeUpi: `scam${i}@ybl`,
      amount: 900,
      channel: 'collect',
      timestamp: minutesAgo(2 + i * 3),
    }));
  it('fires on the 3rd collect request from unknown payees in 30 min', async () => {
    const r = await run(
      'collect_abuse',
      makeTxn({ channel: 'collect', payeeUpi: 'scam9@ybl' }),
      makeCtx({ txns: collects(2) }),
    );
    expect(r?.detail).toContain('3 collect requests');
  });
  it('does not fire for non-collect channels, too few requests, or known payees', async () => {
    expect(
      await run('collect_abuse', makeTxn({ channel: 'p2p' }), makeCtx({ txns: collects(5) })),
    ).toBeNull();
    expect(
      await run(
        'collect_abuse',
        makeTxn({ channel: 'collect', payeeUpi: 'scam9@ybl' }),
        makeCtx({ txns: collects(1) }),
      ),
    ).toBeNull();
    const knownBefore = collects(2).map((t) => ({ ...t, timestamp: minutesAgo(200) })); // outside window
    const ctx = makeCtx({ txns: [...knownBefore, ...collects(2)] });
    // both scam0 and scam1 were paid before the window opened, so they are "known" payees
    expect(
      await run('collect_abuse', makeTxn({ channel: 'collect', payeeUpi: 'scam0@ybl' }), ctx),
    ).toBeNull();
  });
});

describe('new_account_activity', () => {
  const young = (hoursOld) => ({
    'priya.s@oksbi': { createdAt: new Date(NOW.getTime() - hoursOld * 3_600_000) },
  });
  it('fires when a payee younger than 24h receives more than the threshold', async () => {
    const r = await run(
      'new_account_activity',
      makeTxn({ amount: 30000 }),
      makeCtx({ accounts: young(3) }),
    );
    expect(r?.detail).toContain('3.0h old');
  });
  it('does not fire for older accounts, small amounts, or unknown payees', async () => {
    expect(
      await run(
        'new_account_activity',
        makeTxn({ amount: 30000 }),
        makeCtx({ accounts: young(48) }),
      ),
    ).toBeNull();
    expect(
      await run('new_account_activity', makeTxn({ amount: 5000 }), makeCtx({ accounts: young(3) })),
    ).toBeNull();
    expect(await run('new_account_activity', makeTxn({ amount: 30000 }), makeCtx())).toBeNull();
  });
});
