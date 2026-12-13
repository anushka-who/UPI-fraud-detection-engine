import mongoose from 'mongoose';

const firedRuleSchema = new mongoose.Schema(
  { key: String, weight: Number, detail: String },
  { _id: false },
);

export const CHANNELS = ['qr', 'intent', 'collect', 'p2p'];
export const TXN_STATUSES = ['approved', 'flagged', 'blocked'];

const transactionSchema = new mongoose.Schema({
  txnId: { type: String, required: true, unique: true },
  payerUpi: { type: String, required: true },
  payeeUpi: { type: String, required: true },
  amount: { type: Number, required: true, min: 0.01 }, // rupees, max 2 decimals
  timestamp: { type: Date, required: true },
  channel: { type: String, enum: CHANNELS, required: true },
  deviceId: { type: String, required: true },
  ip: { type: String },
  city: { type: String },
  status: { type: String, enum: TXN_STATUSES, required: true },
  riskScore: { type: Number, min: 0, max: 100, required: true },
  triggeredRules: { type: [firedRuleSchema], default: [] },
  isFraudGroundTruth: { type: Boolean, default: false },
  fraudScenario: { type: String, default: null },
});

// Every scoring lookup is served by one of these (see services/scoring/context.js).
transactionSchema.index({ payerUpi: 1, timestamp: 1 });
transactionSchema.index({ payeeUpi: 1, timestamp: 1 });
transactionSchema.index({ timestamp: 1 });
transactionSchema.index({ status: 1, timestamp: 1 });

export const Transaction =
  mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
