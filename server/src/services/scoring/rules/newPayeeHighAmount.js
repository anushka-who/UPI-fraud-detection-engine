import { inr } from '../helpers.js';

export const newPayeeHighAmount = {
  key: 'new_payee_high_amount',
  name: 'New payee, high amount',
  description: 'First-ever payment to this payee, above an amount threshold.',
  defaults: { weight: 20, params: { amountThreshold: 10000 } },

  async evaluate(txn, ctx, { weight, params }) {
    if (txn.amount <= params.amountThreshold) return null;
    const paidBefore = await ctx.hasPaidPayee(txn.payerUpi, txn.payeeUpi, txn.timestamp);
    if (paidBefore) return null;
    return {
      key: this.key,
      weight,
      detail: `First payment from ${txn.payerUpi} to ${txn.payeeUpi}, and it is ${inr(txn.amount)}`,
    };
  },
};
