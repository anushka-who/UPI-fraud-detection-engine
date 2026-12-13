import { windowStart } from '../helpers.js';

export const velocityPayer = {
  key: 'velocity_payer',
  name: 'Payer velocity',
  description: 'The payer made more than N transactions in M minutes (bots, takeover bursts).',
  defaults: { weight: 25, params: { maxTxns: 5, windowMinutes: 10 } },

  async evaluate(txn, ctx, { weight, params }) {
    const since = windowStart(txn, params.windowMinutes);
    const recent = await ctx.getPayerTxns(txn.payerUpi, since, txn.timestamp);
    const count = recent.length + 1; // +1 = this txn
    if (count <= params.maxTxns) return null;
    return {
      key: this.key,
      weight,
      detail: `${count} transactions by payer in ${params.windowMinutes} min (limit ${params.maxTxns})`,
    };
  },
};
