import mongoose from 'mongoose';
import request from 'supertest';
import { env } from '../../src/config/env.js';
import { connectDb, disconnectDb } from '../../src/config/db.js';
import { seedUsers, seedRules, seedSettings, seedAccounts } from '../../src/seed/seed.js';
import { invalidateScoringConfig } from '../../src/services/scoring/index.js';

export const TEST_PASSWORDS = { admin: 'Admin#Test-123', analyst: 'Analyst#Test-123' };

/** Connect to the dedicated test database, wipe it, and seed it. Never touches real data. */
export async function setupDb() {
  if (env.MONGODB_URI_TEST === env.MONGODB_URI) {
    throw new Error('MONGODB_URI_TEST must differ from MONGODB_URI; refusing to wipe a real DB.');
  }
  await connectDb(env.MONGODB_URI_TEST);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  invalidateScoringConfig();
  await seedUsers({
    adminPassword: TEST_PASSWORDS.admin,
    analystPassword: TEST_PASSWORDS.analyst,
  });
  await seedRules();
  await seedSettings();
  await seedAccounts();
}

export async function teardownDb() {
  await disconnectDb();
}

export async function loginAs(app, who) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: `${who}@example.com`, password: TEST_PASSWORDS[who] });
  return res.body.token;
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/** Poll until fn() returns truthy, or fail. For asserting on async background work. */
export async function waitFor(fn, { timeoutMs = 8000, everyMs = 50 } = {}) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, everyMs));
  }
}
