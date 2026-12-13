import { Account, Alert, Device, Transaction } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { PROFILE_FIELDS } from './transactionController.js';

export async function getOne(req, res) {
  const { upiId } = req.valid.params;
  const account = await Account.findOne({ upiId }).select(PROFILE_FIELDS).lean();
  if (!account) throw new HttpError(404, 'NOT_FOUND', 'Account not found');

  // $or over two indexed fields: Mongo runs one index scan per branch.
  const involved = { $or: [{ payerUpi: upiId }, { payeeUpi: upiId }] };
  const [recentTxns, alerts, devices, byStatus, timeline] = await Promise.all([
    Transaction.find(involved).sort({ timestamp: -1 }).limit(25).select('-_id -__v').lean(),
    Alert.find(involved).sort({ createdAt: -1 }).limit(25).select('-__v').lean(),
    Device.find({ upiId }).sort({ lastSeenAt: -1 }).select('-_id -__v').lean(),
    Transaction.aggregate([{ $match: involved }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Transaction.find(involved)
      .sort({ timestamp: -1 })
      .limit(40)
      .select('timestamp riskScore status -_id')
      .lean(),
  ]);

  const counts = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  res.json({
    account,
    recentTxns,
    alerts,
    devices,
    risk: {
      totalTxns: total,
      flagged: counts.flagged ?? 0,
      blocked: counts.blocked ?? 0,
      openAlerts: alerts.filter((a) => a.status === 'open').length,
      maxRiskScore: timeline.reduce((m, t) => Math.max(m, t.riskScore), 0),
      timeline: timeline.reverse(), // oldest first for charting
    },
  });
}
