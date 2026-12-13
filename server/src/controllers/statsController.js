import { Account, Alert, Transaction } from '../models/index.js';

const pct = (n, d) => (d ? Math.round((n / d) * 10000) / 100 : 0);
const ratio = (n, d) => (d ? Math.round((n / d) * 10000) / 10000 : null);

export async function overview(_req, res) {
  const [byStatus, openAlerts, blockedAmount] = await Promise.all([
    Transaction.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Alert.countDocuments({ status: 'open' }),
    Transaction.aggregate([
      { $match: { status: 'blocked' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);
  const c = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
  const total = (c.approved ?? 0) + (c.flagged ?? 0) + (c.blocked ?? 0);
  res.json({
    totalTxns: total,
    approved: c.approved ?? 0,
    flagged: c.flagged ?? 0,
    blocked: c.blocked ?? 0,
    flaggedPct: pct(c.flagged ?? 0, total),
    blockedPct: pct(c.blocked ?? 0, total),
    openAlerts,
    amountBlocked: Math.round((blockedAmount[0]?.total ?? 0) * 100) / 100,
  });
}

export async function timeseries(req, res) {
  const { interval } = req.valid.query;
  const span = interval === 'hour' ? 24 * 3_600_000 : 30 * 86_400_000;
  const since = new Date(Date.now() - span);
  const rows = await Transaction.aggregate([
    { $match: { timestamp: { $gte: since } } },
    {
      $group: {
        _id: { bucket: { $dateTrunc: { date: '$timestamp', unit: interval } }, status: '$status' },
        n: { $sum: 1 },
      },
    },
    { $sort: { '_id.bucket': 1 } },
  ]);
  const buckets = new Map();
  for (const r of rows) {
    const key = r._id.bucket.toISOString();
    if (!buckets.has(key)) buckets.set(key, { bucket: key, approved: 0, flagged: 0, blocked: 0 });
    buckets.get(key)[r._id.status] = r.n;
  }
  res.json({ interval, items: [...buckets.values()] });
}

export async function topRiskyAccounts(_req, res) {
  // Count flagged/blocked txns for BOTH parties: victims show up as payers, mules as payees.
  const rows = await Transaction.aggregate([
    { $match: { status: { $ne: 'approved' } } },
    { $project: { parties: ['$payerUpi', '$payeeUpi'], riskScore: 1, status: 1 } },
    { $unwind: '$parties' },
    {
      $group: {
        _id: '$parties',
        alerts: { $sum: 1 },
        blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } },
        maxScore: { $max: '$riskScore' },
        avgScore: { $avg: '$riskScore' },
      },
    },
    { $sort: { blocked: -1, alerts: -1, maxScore: -1 } },
    { $limit: 10 },
  ]);
  const accounts = await Account.find({ upiId: { $in: rows.map((r) => r._id) } })
    .select('upiId holderName city riskTag -_id')
    .lean();
  const byUpi = Object.fromEntries(accounts.map((a) => [a.upiId, a]));
  res.json({
    items: rows.map((r) => ({
      upiId: r._id,
      holderName: byUpi[r._id]?.holderName ?? null,
      city: byUpi[r._id]?.city ?? null,
      riskTag: byUpi[r._id]?.riskTag ?? 'normal',
      flaggedOrBlocked: r.alerts,
      blocked: r.blocked,
      maxScore: r.maxScore,
      avgScore: Math.round(r.avgScore),
    })),
  });
}

/**
 * Compares the engine's decisions with the simulator's ground-truth labels.
 * "Predicted fraud" = flagged or blocked. "Actual fraud" = isFraudGroundTruth.
 */
export async function evaluation(_req, res) {
  const [cells, scenarios] = await Promise.all([
    Transaction.aggregate([
      {
        $group: {
          _id: { actual: '$isFraudGroundTruth', predicted: { $ne: ['$status', 'approved'] } },
          n: { $sum: 1 },
        },
      },
    ]),
    Transaction.aggregate([
      { $match: { isFraudGroundTruth: true } },
      {
        $group: {
          _id: '$fraudScenario',
          total: { $sum: 1 },
          detected: { $sum: { $cond: [{ $ne: ['$status', 'approved'] }, 1, 0] } },
          blocked: { $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const cell = (actual, predicted) =>
    cells.find((c) => c._id.actual === actual && c._id.predicted === predicted)?.n ?? 0;
  const tp = cell(true, true);
  const fn = cell(true, false);
  const fp = cell(false, true);
  const tn = cell(false, false);
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  res.json({
    totalEvaluated: tp + fn + fp + tn,
    confusionMatrix: { tp, fp, fn, tn },
    precision,
    recall,
    falsePositiveRate: ratio(fp, fp + tn),
    f1:
      precision && recall
        ? Math.round(((2 * precision * recall) / (precision + recall)) * 10000) / 10000
        : null,
    accuracy: ratio(tp + tn, tp + fn + fp + tn),
    perScenario: scenarios.map((s) => ({
      scenario: s._id ?? 'unlabelled',
      total: s.total,
      detected: s.detected,
      blocked: s.blocked,
      detectionRate: ratio(s.detected, s.total),
    })),
  });
}
