/**
 * Reproducible evaluation run.
 *
 *   npm run evaluate -w server -- --txns 5000 --fraud-rate 0.03 --seed 42
 *
 * Wipes the TEST database, seeds it, drives the simulator on a virtual clock through the real
 * scoring path, then prints precision / recall / false-positive rate against ground truth.
 * Same seed + same start time + same code = same numbers. Results are also written to
 * docs/evaluation-results.json so the README can cite a real run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { seedAccounts, seedRules, seedSettings } from '../seed/seed.js';
import { Simulator } from '../services/simulator/index.js';
import { invalidateScoringConfig } from '../services/scoring/index.js';
import { computeEvaluation } from '../services/evaluation.js';
import { createRng } from '../utils/prng.js';

function parseArgs(argv) {
  const out = {
    txns: 5000,
    fraudRate: 0.03,
    seed: 42,
    tps: 0.3,
    start: '2026-03-02T04:00:00Z',
    out: null,
  };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    const val = argv[i + 1];
    if (key === 'txns') out.txns = Number(val);
    else if (key === 'fraud-rate') out.fraudRate = Number(val);
    else if (key === 'seed') out.seed = Number(val);
    else if (key === 'tps') out.tps = Number(val);
    else if (key === 'start') out.start = val;
    else if (key === 'out') out.out = val;
    else throw new Error(`Unknown option --${key}`);
  }
  return out;
}

const pct = (r, d = 1) => (r == null ? 'n/a' : `${(r * 100).toFixed(d)}%`);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (env.MONGODB_URI_TEST === env.MONGODB_URI) {
    throw new Error('MONGODB_URI_TEST must differ from MONGODB_URI; refusing to wipe a real DB.');
  }
  await connectDb(env.MONGODB_URI_TEST);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  invalidateScoringConfig();

  const startMs = Date.parse(args.start);
  // Accounts are created relative to the virtual start so account ages are realistic.
  await seedRules();
  await seedSettings();
  await seedAccounts(startMs);

  const sim = new Simulator({ rng: createRng(args.seed) });
  sim.setConfig({ fraudRate: args.fraudRate, txnsPerSecond: args.tps });
  const t0 = Date.now();
  await sim.runVirtual(args.txns, { startMs });
  const seconds = (Date.now() - t0) / 1000;

  const ev = await computeEvaluation();
  const result = {
    generatedAt: new Date().toISOString(),
    parameters: { ...args, out: undefined },
    simulatorStats: sim.stats,
    runtimeSeconds: Math.round(seconds * 10) / 10,
    ...ev,
  };

  const { tp, fp, fn, tn } = ev.confusionMatrix;
  console.log(
    `\nEvaluated ${ev.totalEvaluated} transactions (${sim.stats.fraudEmitted} fraud) in ${seconds.toFixed(1)}s`,
  );
  console.log(`  TP ${tp}   FN ${fn}   FP ${fp}   TN ${tn}`);
  console.log(
    `  precision ${pct(ev.precision)}   recall ${pct(ev.recall)}   FPR ${pct(ev.falsePositiveRate, 2)}   F1 ${pct(ev.f1)}`,
  );
  console.log('  per scenario:');
  for (const s of ev.perScenario) {
    console.log(
      `    ${s.scenario.padEnd(18)} ${String(s.detected).padStart(4)}/${String(s.total).padEnd(4)} ${pct(s.detectionRate, 0)}`,
    );
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const outPath = resolve(here, '../../../', args.out ?? 'docs/evaluation-results.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`\nSaved ${outPath}`);
}

main()
  .catch((err) => {
    console.error(`Evaluation failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
