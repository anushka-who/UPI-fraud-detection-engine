import { windowStart } from '../helpers.js';

export const fanOut = {
  key: 'fan_out',
  name: 'Fan-out',
  description: 'One payer sends money to many different payees in a short time (cash-out spree).',
  defaults: { weight: 30, params: { maxPayees: 5, windowMinutes: 30 } },

  async evaluate(txn, ctx, { weight, params }) {
    const since = windowStart(txn, params.windowMinutes);
    const recent = await ctx.getPayerTxns(txn.payerUpi, since, txn.timestamp);
    const payees = new Set(recent.map((t) => t.payeeUpi));
    payees.add(txn.payeeUpi);
    if (payees.size <= params.maxPayees) return null;
    return {
      key: this.key,
      weight,
      detail: `${payees.size} unique payees in ${params.windowMinutes} min (limit ${params.maxPayees})`,
    };
  },
};
