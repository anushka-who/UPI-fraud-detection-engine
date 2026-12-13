import mongoose from 'mongoose';

const ruleSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  weight: { type: Number, required: true, min: 1, max: 100 },
  enabled: { type: Boolean, default: true },
  params: { type: mongoose.Schema.Types.Mixed, default: {} }, // thresholds, e.g. { maxTxns: 5 }
});

export const Rule = mongoose.models.Rule || mongoose.model('Rule', ruleSchema);
