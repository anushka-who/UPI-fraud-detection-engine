import bcrypt from 'bcryptjs';
import { User, Account, Device, Rule, Setting, DEFAULT_SETTINGS } from '../models/index.js';
import { ALL_RULES } from '../services/scoring/rules/index.js';
import { createRng, round2 } from '../utils/prng.js';
import { CITIES, FIRST_NAMES, LAST_NAMES, UPI_HANDLES, MERCHANT_NAMES } from '../utils/data.js';

const BCRYPT_COST = 10;
const DAY_MS = 86_400_000;
export const PERSONAL_COUNT = 170;
export const MERCHANT_COUNT = 30; // 170 + 30 = ~200 accounts
export const MULE_COUNT = 8;

/** Create the two demo users; passwords come from env vars, never from the repo. */
export async function seedUsers({ adminPassword, analystPassword }) {
  if (!adminPassword || !analystPassword) {
    throw new Error(
      'ADMIN_PASSWORD and ANALYST_PASSWORD must be set in server/.env before seeding.',
    );
  }
  const wanted = [
    { email: 'admin@example.com', name: 'Admin User', role: 'admin', password: adminPassword },
    {
      email: 'analyst@example.com',
      name: 'Analyst User',
      role: 'analyst',
      password: analystPassword,
    },
  ];
  let created = 0;
  for (const u of wanted) {
    const existing = await User.findOne({ email: u.email }).select('+passwordHash');
    if (!existing) {
      const passwordHash = await bcrypt.hash(u.password, BCRYPT_COST);
      await User.create({ email: u.email, name: u.name, role: u.role, passwordHash });
      created += 1;
    } else if (!(await bcrypt.compare(u.password, existing.passwordHash))) {
      // Keep the DB in step with the env var if the password was changed.
      existing.passwordHash = await bcrypt.hash(u.password, BCRYPT_COST);
      await existing.save();
    }
  }
  return created;
}

/** Insert missing rules only, so admin edits to weights/params survive a re-seed. */
export async function seedRules() {
  const ops = ALL_RULES.map((r) => ({
    updateOne: {
      filter: { key: r.key },
      update: {
        $setOnInsert: {
          key: r.key,
          name: r.name,
          description: r.description,
          weight: r.defaults.weight,
          enabled: true,
          params: r.defaults.params,
        },
      },
      upsert: true,
    },
  }));
  const res = await Rule.bulkWrite(ops);
  return res.upsertedCount;
}

export async function seedSettings() {
  const res = await Setting.updateOne(
    { key: 'global' },
    { $setOnInsert: { key: 'global', ...DEFAULT_SETTINGS } },
    { upsert: true },
  );
  return res.upsertedCount;
}

const hex = (rng, len) => Array.from({ length: len }, () => rng.int(0, 15).toString(16)).join('');

/** Deterministic account list (fixed PRNG seed), so seeding twice yields the same accounts. */
export function generateAccounts(now = Date.now()) {
  const rng = createRng(20260101);
  const used = new Set();
  const accounts = [];

  for (let i = 0; i < PERSONAL_COUNT; i += 1) {
    const first = rng.pick(FIRST_NAMES);
    const last = rng.pick(LAST_NAMES);
    const handle = rng.pick(UPI_HANDLES);
    let upiId = `${first.toLowerCase()}.${last[0].toLowerCase()}@${handle}`;
    for (let n = 2; used.has(upiId); n += 1) {
      upiId = `${first.toLowerCase()}.${last[0].toLowerCase()}${n}@${handle}`;
    }
    used.add(upiId);
    const isMule = i < MULE_COUNT; // ground truth for the simulator's mule_fan_in scenario
    accounts.push({
      upiId,
      holderName: `${first} ${last}`,
      city: rng.pick(CITIES),
      kycLevel: isMule ? 'min' : rng.chance(0.85) ? 'full' : 'min',
      accountType: 'personal',
      // Mules are typically freshly opened accounts.
      createdAt: new Date(now - (isMule ? rng.int(2, 20) : rng.int(60, 700)) * DAY_MS),
      avgTxnAmount: round2(rng.logNormal(Math.log(450), 0.35)),
      txnCount: rng.int(20, 160),
      isMule,
      riskTag: 'normal',
      deviceCount: rng.chance(0.4) ? 2 : 1,
    });
  }

  for (let i = 0; i < MERCHANT_COUNT; i += 1) {
    const name = MERCHANT_NAMES[i % MERCHANT_NAMES.length];
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    let upiId = `${slug}@${rng.pick(['okicici', 'okhdfcbank', 'paytm'])}`;
    for (let n = 2; used.has(upiId); n += 1) upiId = `${slug}${n}@okicici`;
    used.add(upiId);
    accounts.push({
      upiId,
      holderName: name,
      city: rng.pick(CITIES),
      kycLevel: 'full',
      accountType: 'merchant',
      createdAt: new Date(now - rng.int(200, 900) * DAY_MS),
      avgTxnAmount: round2(rng.logNormal(Math.log(300), 0.4)),
      txnCount: rng.int(400, 3000),
      isMule: false,
      riskTag: 'normal',
      deviceCount: 1,
    });
  }

  // Attach devices after accounts so the PRNG stream for accounts stays stable.
  const devRng = createRng(777);
  return accounts.map(({ deviceCount, ...acct }) => ({
    ...acct,
    devices: Array.from({ length: deviceCount }, () => `dev-${hex(devRng, 10)}`),
  }));
}

/** Upsert accounts and their devices. Existing rows are left untouched (idempotent). */
export async function seedAccounts(now = Date.now()) {
  const generated = generateAccounts(now);
  const accountOps = generated.map(({ devices: _d, ...acct }) => ({
    updateOne: { filter: { upiId: acct.upiId }, update: { $setOnInsert: acct }, upsert: true },
  }));
  const deviceOps = generated.flatMap((a) =>
    a.devices.map((deviceId) => ({
      updateOne: {
        filter: { deviceId, upiId: a.upiId },
        update: {
          $setOnInsert: {
            deviceId,
            upiId: a.upiId,
            firstSeenAt: a.createdAt,
            lastSeenAt: new Date(now),
          },
        },
        upsert: true,
      },
    })),
  );
  const [acc, dev] = await Promise.all([
    Account.bulkWrite(accountOps),
    Device.bulkWrite(deviceOps),
  ]);
  return { accounts: acc.upsertedCount, devices: dev.upsertedCount };
}

export async function seedAll(env) {
  const users = await seedUsers({
    adminPassword: env.ADMIN_PASSWORD,
    analystPassword: env.ANALYST_PASSWORD,
  });
  const rules = await seedRules();
  const settings = await seedSettings();
  const { accounts, devices } = await seedAccounts();
  return { users, rules, settings, accounts, devices };
}
