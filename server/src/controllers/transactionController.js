import { Account, Alert, Transaction } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { processTransaction } from '../services/transactionService.js';

// isMule is simulator ground truth and must never reach the analyst UI.
export const PROFILE_FIELDS =
  'upiId holderName city kycLevel accountType riskTag avgTxnAmount txnCount createdAt -_id';

export async function create(req, res) {
  const body = { ...req.valid.body };
  // Ground-truth labels are simulator metadata; ignore them from non-admin callers.
  if (req.user.role !== 'admin') {
    delete body.isFraudGroundTruth;
    delete body.fraudScenario;
  }
  const { transaction, alert } = await processTransaction(body);
  res.status(201).json({ transaction, alert });
}

export async function list(req, res) {
  const { status, payerUpi, payeeUpi, minAmount, from, to, page, limit } = req.valid.query;
  const filter = {};
  if (status) filter.status = status;
  if (payerUpi) filter.payerUpi = payerUpi;
  if (payeeUpi) filter.payeeUpi = payeeUpi;
  if (minAmount !== undefined) filter.amount = { $gte: minAmount };
  if (from || to) filter.timestamp = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-_id -__v')
      .lean(),
    Transaction.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

export async function getOne(req, res) {
  const txn = await Transaction.findOne({ txnId: req.valid.params.txnId }).select('-__v').lean();
  if (!txn) throw new HttpError(404, 'NOT_FOUND', 'Transaction not found');
  const [alert, payer, payee] = await Promise.all([
    Alert.findOne({ txnId: txn.txnId }).lean(),
    Account.findOne({ upiId: txn.payerUpi }).select(PROFILE_FIELDS).lean(),
    Account.findOne({ upiId: txn.payeeUpi }).select(PROFILE_FIELDS).lean(),
  ]);
  res.json({ transaction: txn, alert, payer, payee });
}
