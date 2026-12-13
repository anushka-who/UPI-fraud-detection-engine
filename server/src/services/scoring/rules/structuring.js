import { windowStart, inr } from '../helpers.js';

export const structuring = {
  key: 'structuring',
  name: 'Structuring (smurfing)',
  description: 'Repeated payments just under the limit, to stay beneath a monitoring threshold.',
  defaults: {
    weight: 30,
    params: { limit: 50000, minPct: 0.9, minCount: 3, windowMinutes: 60 },
  },

  async evaluate(txn, ctx, { weight, params }) {
    const floor = params.limit * params.minPct;
    const inBand = (amount) => amount >= floor && amount <= params.limit;
    // The txn being scored must itself be in the band, otherwise an unrelated small payment
    // would inherit blame for earlier structuring.
    if (!inBand(txn.amount)) return null;

    const since = windowStart(txn, params.windowMinutes);
    const recent = await ctx.getPayerTxns(txn.payerUpi, since, txn.timestamp);
    const count = recent.filter((t) => inBand(t.amount)).length + 1;
    if (count < params.minCount) return null;
    return {
      key: this.key,
      weight,
      detail: `${count} payments between ${inr(floor)} and ${inr(params.limit)} within ${params.windowMinutes} min`,
    };
  },
};
