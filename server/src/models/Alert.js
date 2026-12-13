import mongoose from 'mongoose';

const reasonSchema = new mongoose.Schema(
  { key: String, weight: Number, detail: String },
  { _id: false },
);

export const ALERT_STATUSES = ['open', 'confirmed_fraud', 'false_positive'];

const alertSchema = new mongoose.Schema({
  txnId: { type: String, required: true, unique: true }, // one alert per flagged/blocked txn
  riskScore: { type: Number, required: true },
  reasons: { type: [reasonSchema], default: [] }, // copy of the fired rules at scoring time
  status: { type: String, enum: ALERT_STATUSES, default: 'open' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  notes: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  // Denormalised from the transaction so the queue can render without a join.
  payerUpi: String,
  payeeUpi: String,
  amount: Number,
  txnStatus: { type: String, enum: ['flagged', 'blocked'] },
});
alertSchema.index({ status: 1, riskScore: -1 });
alertSchema.index({ createdAt: -1 });
alertSchema.index({ payeeUpi: 1 });
alertSchema.index({ payerUpi: 1 });

export const Alert = mongoose.models.Alert || mongoose.model('Alert', alertSchema);
