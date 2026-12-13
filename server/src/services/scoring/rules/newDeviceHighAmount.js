import { inr } from '../helpers.js';

export const newDeviceHighAmount = {
  key: 'new_device_high_amount',
  name: 'New device, high amount',
  description: 'Payment from a device never seen for this payer, above an amount threshold.',
  defaults: { weight: 30, params: { amountThreshold: 10000 } },

  async evaluate(txn, ctx, { weight, params }) {
    if (txn.amount <= params.amountThreshold) return null;
    const known = await ctx.hasDevice(txn.payerUpi, txn.deviceId, txn.timestamp);
    if (known) return null;
    return {
      key: this.key,
      weight,
      detail: `${inr(txn.amount)} sent from a device not previously seen for ${txn.payerUpi}`,
    };
  },
};
