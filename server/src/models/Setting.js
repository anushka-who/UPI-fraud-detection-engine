import mongoose from 'mongoose';

// Singleton document (key = 'global'). Thresholds: score < flaggedFrom approves,
// flaggedFrom..blockedFrom-1 flags, >= blockedFrom blocks.
const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'global' },
  flaggedFrom: { type: Number, default: 40, min: 1, max: 100 },
  blockedFrom: { type: Number, default: 70, min: 1, max: 100 },
});

export const DEFAULT_SETTINGS = { flaggedFrom: 40, blockedFrom: 70 };
export const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
