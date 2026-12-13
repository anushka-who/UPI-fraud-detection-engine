import { inr } from '../helpers.js';

export const highAmount = {
  key: 'high_amount',
  name: 'Unusually high amount',
  description:
    "Amount is above an absolute limit, or more than N times the payer's own average payment.",
  defaults: {
    weight: 30,
    // relativeMinAmount / minHistory stop ordinary small-ticket accounts from tripping the
    // "5x average" test on a normal ₹1,500 payment; the brief's rule would otherwise be noisy.
    params: { multiplier: 5, absoluteLimit: 50000, relativeMinAmount: 2000, minHistory: 5 },
  },

  async evaluate(txn, ctx, { weight, params }) {
    if (txn.amount > params.absoluteLimit) {
      return {
        key: this.key,
        weight,
        detail: `${inr(txn.amount)} exceeds the absolute limit of ${inr(params.absoluteLimit)}`,
      };
    }
    const account = await ctx.getAccount(txn.payerUpi);
    if (!account || account.txnCount < params.minHistory || !(account.avgTxnAmount > 0))
      return null;
    if (txn.amount < params.relativeMinAmount) return null;
    if (txn.amount <= params.multiplier * account.avgTxnAmount) return null;
    return {
      key: this.key,
      weight,
      detail: `${inr(txn.amount)} is ${(txn.amount / account.avgTxnAmount).toFixed(1)}x the payer's average of ${inr(account.avgTxnAmount)}`,
    };
  },
};
