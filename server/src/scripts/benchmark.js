/**
 * Scoring latency benchmark.
 *
 *   npm run benchmark -w server -- --rows 100000 --samples 1000
 *
 * Fills the TEST database with synthetic history, then times scoreWithDb() (all 11 rules plus
 * their Mongo lookups) for fresh transactions. Also checks that each lookup uses an index.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { seedAccounts, seedRules, seedSettings } from '../seed/seed.js';
import { Account, Transaction } from '../models/index.js';
import { scoreWithDb, invalidateScoringConfig } from '../services/scoring/index.js';
import { createRng, round2 } from '../utils/prng.js';

const args = { rows: 100_000, samples: 1000 };
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i].replace(/^--/, '');
  if (k in args) args[k] = Number(process.argv[i + 1]);
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

async function main() {
  if (env.MONGODB_URI_TEST === env.MONGODB_URI) throw new Error('Refusing to wipe a real DB.');
  await connectDb(env.MONGODB_URI_TEST);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  invalidateScoringConfig();
  const nowMs = Date.now();
  await seedRules();
  await seedSettings();
  await seedAccounts(nowMs - 60 * 86_400_000);
  const accounts = await Account.find().select('upiId city').lean();
  const rng = createRng(2026);

  console.log(`Inserting ${args.rows} historical transactions...`);
  const WEEK = 14 * 86_400_000;
  for (let done = 0; done < args.rows; done += 10_000) {
    const batch = Array.from({ length: Math.min(10_000, args.rows - done) }, () => {
      const payer = rng.pick(accounts);
      let payee = rng.pick(accounts);
      if (payee.upiId === payer.upiId)
        payee = accounts[(accounts.indexOf(payee) + 1) % accounts.length];
      return {
        txnId: randomUUID(),
        payerUpi: payer.upiId,
        payeeUpi: payee.upiId,
        amount: round2(Math.min(5000, rng.logNormal(Math.log(300), 1))),
        timestamp: new Date(nowMs - rng.next() * WEEK),
        channel: rng.pick(['qr', 'intent', 'p2p', 'collect']),
        deviceId: `dev-bench-${rng.int(1, 3)}`,
        city: payer.city,
        status: 'approved',
        riskScore: 0,
        triggeredRules: [],
      };
    });
    await Transaction.insertMany(batch, { ordered: false });
  }
  const total = await Transaction.countDocuments();
  console.log(`History ready: ${total} transactions`);

  // Index check: every look-back query should use an index scan, not a collection scan.
  const probe = accounts[0].upiId;
  const from = new Date(nowMs - 3_600_000);
  const plans = {
    'payer window (payerUpi,timestamp)': Transaction.find({
      payerUpi: probe,
      timestamp: { $gte: from, $lt: new Date(nowMs) },
    }),
    'payee window (payeeUpi,timestamp)': Transaction.find({
      payeeUpi: probe,
      timestamp: { $gte: from, $lt: new Date(nowMs) },
    }),
    'paid-payee exists (payerUpi,timestamp)': Transaction.find({
      payerUpi: probe,
      payeeUpi: accounts[1].upiId,
      timestamp: { $lt: new Date(nowMs) },
      status: { $ne: 'blocked' },
    }).limit(1),
  };
  const indexUse = {};
  for (const [name, q] of Object.entries(plans)) {
    const plan = JSON.stringify(await q.explain('queryPlanner'));
    indexUse[name] = plan.includes('IXSCAN') && !plan.includes('COLLSCAN');
    console.log(`  ${indexUse[name] ? 'IXSCAN ' : 'COLLSCAN'}  ${name}`);
  }

  console.log(`Timing ${args.samples} scoring calls...`);
  const times = [];
  for (let i = 0; i < args.samples; i += 1) {
    const payer = rng.pick(accounts);
    const payee = rng.pick(accounts.filter((a) => a.upiId !== payer.upiId));
    const txn = {
      txnId: randomUUID(),
      payerUpi: payer.upiId,
      payeeUpi: payee.upiId,
      // Mix of small and large amounts so the heavier rule branches run too.
      amount: rng.chance(0.3) ? rng.int(12, 60) * 1000 : round2(rng.logNormal(Math.log(300), 1)),
      timestamp: new Date(),
      channel: rng.pick(['qr', 'intent', 'p2p', 'collect']),
      deviceId: rng.chance(0.2) ? `dev-new-${i}` : 'dev-bench-1',
      city: payer.city,
    };
    const t0 = process.hrtime.bigint();
    await scoreWithDb(txn);
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((s, t) => s + t, 0) / times.length;
  const result = {
    generatedAt: new Date().toISOString(),
    historicalTransactions: total,
    samples: times.length,
    latencyMs: {
      mean: +mean.toFixed(2),
      p50: +quantile(times, 0.5).toFixed(2),
      p95: +quantile(times, 0.95).toFixed(2),
      p99: +quantile(times, 0.99).toFixed(2),
      max: +times[times.length - 1].toFixed(2),
    },
    indexUse,
    target: 'well under 50 ms',
  };
  console.log('\nScoring latency (ms):', result.latencyMs);
  console.log(result.latencyMs.p99 < 50 ? 'PASS: p99 under 50 ms' : 'FAIL: p99 is not under 50 ms');

  const here = dirname(fileURLToPath(import.meta.url));
  const outPath = resolve(here, '../../../docs/benchmark-results.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Saved ${outPath}`);
}

main()
  .catch((err) => {
    console.error(`Benchmark failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
