import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Account, Alert, Transaction } from '../src/models/index.js';
import { setupDb, teardownDb, loginAs, bearer, waitFor } from './helpers/db.js';

const app = createApp();
let admin;
let analyst;
let people; // seeded personal, non-mule accounts
let mule;

// Build a valid POST /transactions body. Defaults to a small ordinary payment.
const body = (over = {}) => ({
  payerUpi: people[0].upiId,
  payeeUpi: people[1].upiId,
  amount: 250,
  channel: 'p2p',
  deviceId: 'dev-api-test-1',
  ...over,
});

beforeAll(async () => {
  await setupDb();
  admin = await loginAs(app, 'admin');
  analyst = await loginAs(app, 'analyst');
  people = await Account.find({ accountType: 'personal', isMule: false }).limit(20).lean();
  mule = await Account.findOne({ isMule: true }).lean();
});
afterAll(teardownDb);

describe('auth', () => {
  it('logs in with valid credentials and returns a token and user', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ADMIN@example.com', password: 'Admin#Test-123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^eyJ/);
    expect(res.body.user).toMatchObject({ email: 'admin@example.com', role: 'admin' });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('rejects a wrong password with the standard error shape', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'nope' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects NoSQL operator injection in the login body', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('GET /auth/me needs a token and returns the caller', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/auth/me').set('Authorization', 'Bearer junk')).status,
    ).toBe(401);
    const ok = await request(app).get('/api/auth/me').set(bearer(analyst));
    expect(ok.body.user.role).toBe('analyst');
  });
});

describe('role guards', () => {
  it('blocks unauthenticated access to data routes', async () => {
    for (const path of ['/api/transactions', '/api/alerts', '/api/rules', '/api/stats/overview']) {
      expect((await request(app).get(path)).status).toBe(401);
    }
  });

  it('lets analysts read rules but not change them; admins can', async () => {
    expect((await request(app).get('/api/rules').set(bearer(analyst))).status).toBe(200);
    const denied = await request(app)
      .put('/api/rules/velocity_payer')
      .set(bearer(analyst))
      .send({ weight: 10 });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
  });

  it('keeps simulator and settings writes admin-only', async () => {
    expect((await request(app).post('/api/simulator/start').set(bearer(analyst))).status).toBe(403);
    expect((await request(app).get('/api/simulator/status').set(bearer(analyst))).status).toBe(403);
    expect(
      (
        await request(app)
          .put('/api/settings')
          .set(bearer(analyst))
          .send({ flaggedFrom: 30, blockedFrom: 60 })
      ).status,
    ).toBe(403);
  });
});

describe('transaction flow', () => {
  it('approves an ordinary payment: stored, scored, no alert', async () => {
    const res = await request(app).post('/api/transactions').set(bearer(analyst)).send(body());
    expect(res.status).toBe(201);
    expect(res.body.transaction).toMatchObject({ status: 'approved', riskScore: 0 });
    expect(res.body.alert).toBeNull();
    expect(await Alert.countDocuments({ txnId: res.body.transaction.txnId })).toBe(0);
  });

  it('blocks a risky payment, stores it with fired rules, and creates one alert', async () => {
    // New device + new payee + > 5x average, 25,000: should clear the block threshold (70).
    const res = await request(app)
      .post('/api/transactions')
      .set(bearer(analyst))
      .send(
        body({
          payerUpi: people[2].upiId,
          payeeUpi: mule.upiId,
          amount: 25000,
          deviceId: 'dev-evil-1',
        }),
      );
    expect(res.status).toBe(201);
    const { transaction, alert } = res.body;
    expect(transaction.status).toBe('blocked');
    expect(transaction.riskScore).toBeGreaterThanOrEqual(70);
    const keys = transaction.triggeredRules.map((r) => r.key);
    expect(keys).toEqual(
      expect.arrayContaining(['new_device_high_amount', 'new_payee_high_amount', 'high_amount']),
    );
    expect(transaction.triggeredRules.every((r) => r.detail)).toBe(true);
    expect(alert).toMatchObject({ txnId: transaction.txnId, status: 'open', txnStatus: 'blocked' });
    expect(await Alert.countDocuments({ txnId: transaction.txnId })).toBe(1);
  });

  it('does not let a blocked payment teach the system: device stays untrusted', async () => {
    const again = await request(app)
      .post('/api/transactions')
      .set(bearer(analyst))
      .send(
        body({
          payerUpi: people[2].upiId,
          payeeUpi: mule.upiId,
          amount: 26000,
          deviceId: 'dev-evil-1',
        }),
      );
    expect(again.body.transaction.triggeredRules.map((r) => r.key)).toContain(
      'new_device_high_amount',
    );
  });

  it('updates the payer baseline only for approved payments', async () => {
    const before = await Account.findOne({ upiId: people[5].upiId }).lean();
    await request(app)
      .post('/api/transactions')
      .set(bearer(analyst))
      .send(body({ payerUpi: people[5].upiId, payeeUpi: people[6].upiId, amount: 100 }));
    const after = await Account.findOne({ upiId: people[5].upiId }).lean();
    expect(after.txnCount).toBe(before.txnCount + 1);
    expect(after.avgTxnAmount).not.toBe(before.avgTxnAmount);
  });

  it('only honours ground-truth labels from admins', async () => {
    const asAnalyst = await request(app)
      .post('/api/transactions')
      .set(bearer(analyst))
      .send(
        body({
          payerUpi: people[7].upiId,
          payeeUpi: people[8].upiId,
          isFraudGroundTruth: true,
          fraudScenario: 'x',
        }),
      );
    expect(asAnalyst.body.transaction.isFraudGroundTruth).toBe(false);
    const asAdmin = await request(app)
      .post('/api/transactions')
      .set(bearer(admin))
      .send(
        body({
          payerUpi: people[7].upiId,
          payeeUpi: people[8].upiId,
          isFraudGroundTruth: true,
          fraudScenario: 'smurfing',
        }),
      );
    expect(asAdmin.body.transaction).toMatchObject({
      isFraudGroundTruth: true,
      fraudScenario: 'smurfing',
    });
  });

  it('validates input: bad amounts, same payer/payee, unknown accounts, extra fields', async () => {
    const post = (b) => request(app).post('/api/transactions').set(bearer(analyst)).send(b);
    expect((await post(body({ amount: -5 }))).status).toBe(400);
    expect((await post(body({ amount: 10.999 }))).status).toBe(400);
    expect((await post(body({ payeeUpi: people[0].upiId }))).status).toBe(400);
    expect((await post(body({ channel: 'carrier-pigeon' }))).status).toBe(400);
    expect((await post({ ...body(), status: 'approved' })).status).toBe(400); // strict: no smuggling
    expect((await post(body({ payerUpi: 'ghost.x@okaxis' }))).body.error.code).toBe(
      'UNKNOWN_PAYER',
    );
    expect((await post(body({ payeeUpi: 'ghost.x@okaxis' }))).body.error.code).toBe(
      'UNKNOWN_PAYEE',
    );
    expect(
      (await post(body({ timestamp: new Date(Date.now() + 3_600_000).toISOString() }))).status,
    ).toBe(400);
  });

  it('lists with filters and pagination, and rejects operator injection in queries', async () => {
    const all = await request(app).get('/api/transactions?limit=2&page=1').set(bearer(analyst));
    expect(all.status).toBe(200);
    expect(all.body.items).toHaveLength(2);
    expect(all.body.total).toBeGreaterThanOrEqual(4);

    const blocked = await request(app).get('/api/transactions?status=blocked').set(bearer(analyst));
    expect(blocked.body.items.length).toBeGreaterThan(0);
    expect(blocked.body.items.every((t) => t.status === 'blocked')).toBe(true);

    const big = await request(app).get('/api/transactions?minAmount=20000').set(bearer(analyst));
    expect(big.body.items.every((t) => t.amount >= 20000)).toBe(true);

    const inject = await request(app)
      .get('/api/transactions?status[$ne]=approved')
      .set(bearer(analyst));
    expect(inject.status).toBe(400);
    const inject2 = await request(app)
      .get('/api/transactions?payerUpi[$regex]=.*')
      .set(bearer(analyst));
    expect(inject2.status).toBe(400);
  });

  it('returns transaction detail with mini-profiles and never leaks isMule', async () => {
    const t = await Transaction.findOne({ status: 'blocked' }).lean();
    const res = await request(app).get(`/api/transactions/${t.txnId}`).set(bearer(analyst));
    expect(res.status).toBe(200);
    expect(res.body.transaction.txnId).toBe(t.txnId);
    expect(res.body.alert.txnId).toBe(t.txnId);
    expect(res.body.payer.upiId).toBe(t.payerUpi);
    expect(JSON.stringify(res.body)).not.toContain('isMule');
    expect(
      (await request(app).get('/api/transactions/not-a-uuid').set(bearer(analyst))).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/transactions/3f2b8c1e-8d3a-4a63-9a38-0d3f6a1f0000')
          .set(bearer(analyst))
      ).status,
    ).toBe(404);
  });
});

describe('SSE stream', () => {
  it('emits transaction and alert events for newly scored payments', async () => {
    const server = app.listen(0);
    const { port } = server.address();
    const events = [];
    const req = http.get({ port, path: '/api/stream', headers: bearer(analyst) }, (res) => {
      expect(res.headers['content-type']).toContain('text/event-stream');
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        for (const m of chunk.matchAll(/event: (\w+)\ndata: (.*)\n/g))
          events.push({ name: m[1], data: JSON.parse(m[2]) });
      });
    });
    try {
      await waitFor(() => server.listenerCount('connection') >= 0 && true);
      await new Promise((r) => setTimeout(r, 150)); // let the stream register
      await request(app)
        .post('/api/transactions')
        .set(bearer(analyst))
        .send(
          body({
            payerUpi: people[10].upiId,
            payeeUpi: mule.upiId,
            amount: 30000,
            deviceId: 'dev-sse-1',
          }),
        );
      await waitFor(() => events.some((e) => e.name === 'alert'));
      expect(events.map((e) => e.name)).toEqual(expect.arrayContaining(['transaction', 'alert']));
      expect(events.find((e) => e.name === 'transaction').data.status).toBe('blocked');
    } finally {
      req.destroy();
      server.close();
    }
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/stream')).status).toBe(401);
  });
});

describe('alerts', () => {
  it('lists alerts sorted by score, filterable by status', async () => {
    const res = await request(app).get('/api/alerts?sort=score').set(bearer(analyst));
    expect(res.status).toBe(200);
    const scores = res.body.items.map((a) => a.riskScore);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    const none = await request(app).get('/api/alerts?status=confirmed_fraud').set(bearer(analyst));
    expect(none.body.items).toHaveLength(0);
  });

  it('assigns to self, confirms fraud, sets resolvedAt, and puts the payee on watch', async () => {
    const alert = await Alert.findOne({ status: 'open' }).lean();
    const assign = await request(app)
      .patch(`/api/alerts/${alert._id}`)
      .set(bearer(analyst))
      .send({ assignedTo: 'me' });
    expect(assign.body.alert.assignedTo.email).toBe('analyst@example.com');

    const res = await request(app)
      .patch(`/api/alerts/${alert._id}`)
      .set(bearer(analyst))
      .send({ status: 'confirmed_fraud', notes: 'Victim confirmed by phone' });
    expect(res.status).toBe(200);
    expect(res.body.alert).toMatchObject({
      status: 'confirmed_fraud',
      notes: 'Victim confirmed by phone',
    });
    expect(res.body.alert.resolvedAt).toBeTruthy();
    expect((await Account.findOne({ upiId: alert.payeeUpi }).lean()).riskTag).toBe('watch');
  });

  it('marks false positives resolved without changing the account tag, and can reopen', async () => {
    const alert = await Alert.findOne({ status: 'open' }).lean();
    const before = (await Account.findOne({ upiId: alert.payeeUpi }).lean()).riskTag;
    const fp = await request(app)
      .patch(`/api/alerts/${alert._id}`)
      .set(bearer(analyst))
      .send({ status: 'false_positive' });
    expect(fp.body.alert.status).toBe('false_positive');
    expect((await Account.findOne({ upiId: alert.payeeUpi }).lean()).riskTag).toBe(before);
    const reopened = await request(app)
      .patch(`/api/alerts/${alert._id}`)
      .set(bearer(analyst))
      .send({ status: 'open' });
    expect(reopened.body.alert.resolvedAt).toBeNull();
  });

  it('validates ids and bodies', async () => {
    expect((await request(app).get('/api/alerts/not-an-id').set(bearer(analyst))).status).toBe(400);
    const alert = await Alert.findOne().lean();
    expect(
      (await request(app).patch(`/api/alerts/${alert._id}`).set(bearer(analyst)).send({})).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(`/api/alerts/${alert._id}`)
          .set(bearer(analyst))
          .send({ status: 'closed' })
      ).status,
    ).toBe(400);
    expect(
      (await request(app).get('/api/alerts/507f1f77bcf86cd799439011').set(bearer(analyst))).status,
    ).toBe(404);
  });
});

describe('accounts', () => {
  it('returns profile, recent txns, alerts, devices and a risk summary without isMule', async () => {
    const res = await request(app).get(`/api/accounts/${mule.upiId}`).set(bearer(analyst));
    expect(res.status).toBe(200);
    expect(res.body.account.upiId).toBe(mule.upiId);
    expect(res.body.recentTxns.length).toBeGreaterThan(0);
    expect(res.body.risk.totalTxns).toBeGreaterThan(0);
    expect(Array.isArray(res.body.risk.timeline)).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('isMule');
    expect(
      (await request(app).get('/api/accounts/ghost.x@okaxis').set(bearer(analyst))).status,
    ).toBe(404);
    expect((await request(app).get('/api/accounts/%24ne').set(bearer(analyst))).status).toBe(400);
  });
});

describe('rules and settings', () => {
  it('lists the 11 seeded rules', async () => {
    const res = await request(app).get('/api/rules').set(bearer(analyst));
    expect(res.body.items).toHaveLength(11);
  });

  it('applies an admin rule edit to scoring immediately and validates params', async () => {
    const bad = await request(app)
      .put('/api/rules/new_payee_high_amount')
      .set(bearer(admin))
      .send({ params: { nonsense: 1 } });
    expect(bad.status).toBe(400);
    expect(
      (await request(app).put('/api/rules/ghost_rule').set(bearer(admin)).send({ weight: 5 }))
        .status,
    ).toBe(404);
    expect(
      (await request(app).put('/api/rules/velocity_payer').set(bearer(admin)).send({ weight: 500 }))
        .status,
    ).toBe(400);

    const off = await request(app)
      .put('/api/rules/new_payee_high_amount')
      .set(bearer(admin))
      .send({ enabled: false });
    expect(off.body.rule.enabled).toBe(false);
    const res = await request(app)
      .post('/api/transactions')
      .set(bearer(analyst))
      .send(
        body({
          payerUpi: people[12].upiId,
          payeeUpi: people[13].upiId,
          amount: 15000,
          deviceId: 'dev-rule-edit',
        }),
      );
    expect(res.body.transaction.triggeredRules.map((r) => r.key)).not.toContain(
      'new_payee_high_amount',
    );
    await request(app)
      .put('/api/rules/new_payee_high_amount')
      .set(bearer(admin))
      .send({ enabled: true });
  });

  it('reads and updates thresholds, rejecting inverted ones', async () => {
    expect((await request(app).get('/api/settings').set(bearer(analyst))).body.settings).toEqual({
      flaggedFrom: 40,
      blockedFrom: 70,
    });
    const bad = await request(app)
      .put('/api/settings')
      .set(bearer(admin))
      .send({ flaggedFrom: 80, blockedFrom: 60 });
    expect(bad.status).toBe(400);
    const ok = await request(app)
      .put('/api/settings')
      .set(bearer(admin))
      .send({ flaggedFrom: 35, blockedFrom: 75 });
    expect(ok.body.settings).toEqual({ flaggedFrom: 35, blockedFrom: 75 });
    await request(app)
      .put('/api/settings')
      .set(bearer(admin))
      .send({ flaggedFrom: 40, blockedFrom: 70 });
  });
});

describe('stats', () => {
  it('returns overview totals consistent with stored data', async () => {
    const res = await request(app).get('/api/stats/overview').set(bearer(analyst));
    const total = await Transaction.countDocuments();
    expect(res.body.totalTxns).toBe(total);
    expect(res.body.approved + res.body.flagged + res.body.blocked).toBe(total);
    expect(res.body.amountBlocked).toBeGreaterThan(0);
    expect(res.body.openAlerts).toBe(await Alert.countDocuments({ status: 'open' }));
  });

  it('returns time series buckets and top risky accounts', async () => {
    const ts = await request(app).get('/api/stats/timeseries?interval=hour').set(bearer(analyst));
    expect(ts.status).toBe(200);
    expect(ts.body.items.length).toBeGreaterThan(0);
    expect(ts.body.items[0]).toHaveProperty('approved');
    expect(
      (await request(app).get('/api/stats/timeseries?interval=week').set(bearer(analyst))).status,
    ).toBe(400);
    const top = await request(app).get('/api/stats/top-risky-accounts').set(bearer(analyst));
    expect(top.body.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(top.body)).not.toContain('isMule');
  });

  it('computes the confusion matrix from ground-truth labels', async () => {
    const ev = await request(app).get('/api/stats/evaluation').set(bearer(analyst));
    expect(ev.status).toBe(200);
    const { tp, fp, fn, tn } = ev.body.confusionMatrix;
    expect(tp + fp + fn + tn).toBe(await Transaction.countDocuments());
    // One admin-labelled smurfing txn was approved (small amount): a false negative.
    expect(fn).toBeGreaterThanOrEqual(1);
    expect(ev.body.recall).toBeCloseTo(tp / (tp + fn), 3);
    expect(ev.body.perScenario.find((s) => s.scenario === 'smurfing')).toBeTruthy();
  });
});
