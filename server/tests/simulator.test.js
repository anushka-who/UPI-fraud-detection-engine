import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Simulator } from '../src/services/simulator/index.js';
import { SCENARIO_NAMES, lastIstTime } from '../src/services/simulator/scenarios.js';
import { Transaction, Account } from '../src/models/index.js';
import { createRng } from '../src/utils/prng.js';
import { istHour } from '../src/services/scoring/helpers.js';
import { setupDb, teardownDb, waitFor } from './helpers/db.js';

beforeAll(setupDb);
afterAll(teardownDb);

const newSim = (seed = 7) => new Simulator({ rng: createRng(seed), timeScale: 0.01 });

describe('lastIstTime', () => {
  it('returns the most recent past moment at the requested IST clock time', () => {
    const now = Date.parse('2026-06-15T10:00:00Z'); // 15:30 IST
    const t = lastIstTime(now, 2, 15);
    expect(t).toBeLessThanOrEqual(now);
    expect(now - t).toBeLessThan(24 * 3_600_000);
    expect(istHour(new Date(t))).toBe(2);
  });
});

describe('scenarios', () => {
  it('seeded data has ~200 accounts with mules available', async () => {
    expect(await Account.countDocuments()).toBeGreaterThanOrEqual(190);
    expect(await Account.countDocuments({ isMule: true })).toBeGreaterThan(0);
  });

  for (const name of SCENARIO_NAMES) {
    it(`${name}: injects labelled fraud through the real scoring path`, async () => {
      const sim = newSim();
      const { queued } = await sim.inject(name);
      expect(queued).toBeGreaterThan(0);
      await waitFor(async () => (await Transaction.countDocuments({ fraudScenario: name })) > 0);
      await sim.idle();
      const txns = await Transaction.find({ fraudScenario: name }).lean();
      expect(txns.length).toBeGreaterThan(0);
      for (const t of txns) {
        expect(t.isFraudGroundTruth).toBe(true);
        expect(['approved', 'flagged', 'blocked']).toContain(t.status);
        expect(t.riskScore).toBeGreaterThanOrEqual(0);
      }
      expect(sim.stats.errors).toBe(0);
    });
  }

  it('mule_fan_in triggers the fan-in rule once enough victims have paid', async () => {
    const hit = await Transaction.findOne({
      fraudScenario: 'mule_fan_in',
      'triggeredRules.key': 'fan_in_mule',
    }).lean();
    expect(hit).toBeTruthy();
  });

  it('account_takeover uses odd hours and a new device when not stealthy', async () => {
    // Different seeds explore both variants; at least one must show the full signature.
    let seen = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const sim = newSim(seed);
      await sim.inject('account_takeover');
      await sim.idle();
    }
    const atos = await Transaction.find({ fraudScenario: 'account_takeover' }).lean();
    seen = atos.some((t) => {
      const keys = t.triggeredRules.map((r) => r.key);
      return (
        keys.includes('odd_hours') &&
        keys.includes('new_device_high_amount') &&
        t.status === 'blocked'
      );
    });
    expect(seen).toBe(true);
  });
});

describe('simulator control', () => {
  it('start produces normal and fraud traffic at roughly the configured rate; stop halts it', async () => {
    const sim = new Simulator({ rng: createRng(99), timeScale: 0.01 });
    sim.setConfig({ fraudRate: 0.1, txnsPerSecond: 20 });
    const before = await Transaction.countDocuments();
    await sim.start();
    expect(sim.status().running).toBe(true);
    await waitFor(() => sim.stats.emitted >= 120, { timeoutMs: 20000 });
    sim.stop();
    expect(sim.status().running).toBe(false);
    await new Promise((r) => setTimeout(r, 500));
    const stored = (await Transaction.countDocuments()) - before;
    expect(stored).toBeGreaterThan(80);
    const share = sim.stats.fraudEmitted / sim.stats.emitted;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.25);
    const frozen = await Transaction.countDocuments();
    await new Promise((r) => setTimeout(r, 400));
    expect(await Transaction.countDocuments()).toBe(frozen);
  }, 30000);

  it('rejects start when there are no accounts', async () => {
    const empty = new Simulator({ rng: createRng(1) });
    empty.pools = null;
    // Point it at an empty pool by monkey-patching the loader result via ensurePools guard.
    const original = Account.find;
    Account.find = () => ({ select: () => ({ lean: async () => [] }) });
    try {
      await expect(empty.start()).rejects.toMatchObject({ code: 'NOT_SEEDED' });
    } finally {
      Account.find = original;
    }
  });
});

describe('normal traffic pacing', () => {
  it('never lets ordinary traffic reach the velocity or fan-out thresholds', async () => {
    // Regression: unpaced "normal" payers tripped velocity_payer / fan_out thousands of times,
    // which made the evaluation report a ~70% false-positive rate.
    await Transaction.deleteMany({});
    const sim = newSim(11);
    sim.setConfig({ fraudRate: 0 });
    const startMs = Date.parse('2026-03-02T06:00:00Z'); // IST daytime
    await sim.runVirtual(600, { startMs });
    const rows = await Transaction.find({ isFraudGroundTruth: false })
      .select('payerUpi timestamp')
      .lean();
    const byPayer = new Map();
    for (const r of rows) {
      byPayer.set(r.payerUpi, [...(byPayer.get(r.payerUpi) ?? []), r.timestamp.getTime()]);
    }
    for (const times of byPayer.values()) {
      times.sort((a, b) => a - b);
      times.forEach((t, i) => {
        const inWindow = times.filter((x) => x >= t && x < t + 30 * 60_000).length;
        expect(inWindow).toBeLessThanOrEqual(4);
        expect(i).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('keeps ordinary traffic off an account that is mid-attack', () => {
    const sim = newSim(3);
    const now = Date.now();
    sim.markUnderAttack([{ input: { payerUpi: 'victim@okaxis' } }], now);
    expect(sim.cooldown.ok('victim@okaxis', now + 30 * 60_000)).toBe(false);
    expect(sim.cooldown.ok('victim@okaxis', now + 61 * 60_000)).toBe(true);
  });
});
