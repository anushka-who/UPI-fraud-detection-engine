import mongoose from 'mongoose';

const deviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  upiId: { type: String, required: true },
  firstSeenAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
});
deviceSchema.index({ deviceId: 1, upiId: 1 }, { unique: true });
deviceSchema.index({ upiId: 1 });

export const Device = mongoose.models.Device || mongoose.model('Device', deviceSchema);
