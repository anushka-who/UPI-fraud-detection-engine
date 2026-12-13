import { Transaction } from '../models/index.js';

const ratio = (n, d) => (d ? Math.round((n / d) * 10000) / 10000 : null);

/**
 * Compare the engine's decisions with the simulator's ground-truth labels.
 * "Predicted fraud" = flagged or blocked. "Actual fraud" = isFraudGroundTruth.
 * Ratios are null (not 0) when the denominator is empty, so "no data" is never shown as "0%".
 */
export async function computeEvaluation() {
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
  return {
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
  };
}
