import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema({
  upiId: { type: String, required: true, unique: true, index: true },
  holderName: { type: String, required: true },
  city: { type: String, required: true },
  kycLevel: { type: String, enum: ['min', 'full'], default: 'full' },
  // Extension to the brief: merchants legitimately receive from many payers, so the fan-in
  // rule must be able to tell them apart from personal accounts. See DECISIONS.md.
  accountType: { type: String, enum: ['personal', 'merchant'], default: 'personal' },
  createdAt: { type: Date, default: Date.now },
  avgTxnAmount: { type: Number, default: 0 }, // rolling mean over approved txns
  txnCount: { type: Number, default: 0 },
  isMule: { type: Boolean, default: false }, // simulator ground truth, never sent to the UI
  riskTag: { type: String, enum: ['normal', 'watch', 'blocked'], default: 'normal' },
});

export const Account = mongoose.models.Account || mongoose.model('Account', accountSchema);
