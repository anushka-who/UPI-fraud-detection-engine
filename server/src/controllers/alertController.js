import { Account, Alert, Transaction } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { PROFILE_FIELDS } from './transactionController.js';

export async function list(req, res) {
  const { status, sort, page, limit } = req.valid.query;
  const filter = status ? { status } : {};
  const order = sort === 'score' ? { riskScore: -1, createdAt: -1 } : { createdAt: -1 };
  const [items, total] = await Promise.all([
    Alert.find(filter)
      .sort(order)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('assignedTo', 'name email')
      .select('-__v')
      .lean(),
    Alert.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

export async function getOne(req, res) {
  const alert = await Alert.findById(req.valid.params.id)
    .populate('assignedTo', 'name email')
    .select('-__v')
    .lean();
  if (!alert) throw new HttpError(404, 'NOT_FOUND', 'Alert not found');
  const [transaction, payer, payee] = await Promise.all([
    Transaction.findOne({ txnId: alert.txnId }).select('-__v').lean(),
    Account.findOne({ upiId: alert.payerUpi }).select(PROFILE_FIELDS).lean(),
    Account.findOne({ upiId: alert.payeeUpi }).select(PROFILE_FIELDS).lean(),
  ]);
  res.json({ alert, transaction, payer, payee });
}

export async function patch(req, res) {
  const { status, notes, assignedTo } = req.valid.body;
  const alert = await Alert.findById(req.valid.params.id);
  if (!alert) throw new HttpError(404, 'NOT_FOUND', 'Alert not found');

  if (notes !== undefined) alert.notes = notes;
  if (assignedTo !== undefined) alert.assignedTo = assignedTo === 'me' ? req.user.id : null;

  if (status !== undefined && status !== alert.status) {
    const wasConfirmed = alert.status === 'confirmed_fraud';
    alert.status = status;
    alert.resolvedAt = status === 'open' ? null : new Date();
    // Confirming fraud puts the payee under watch (never downgrades an already blocked account).
    if (status === 'confirmed_fraud' && !wasConfirmed) {
      await Account.updateOne(
        { upiId: alert.payeeUpi, riskTag: 'normal' },
        { $set: { riskTag: 'watch' } },
      );
    }
  }
  await alert.save();
  const fresh = await Alert.findById(alert._id).populate('assignedTo', 'name email').lean();
  res.json({ alert: fresh });
}
