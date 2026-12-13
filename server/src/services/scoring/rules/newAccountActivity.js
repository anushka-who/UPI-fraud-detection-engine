import { inr } from '../helpers.js';

export const newAccountActivity = {
  key: 'new_account_activity',
  name: 'New payee account, large amount',
  description: 'A payee account younger than 24 hours receives a large payment.',
  defaults: { weight: 20, params: { maxAgeHours: 24, amountThreshold: 20000 } },

  async evaluate(txn, ctx, { weight, params }) {
    if (txn.amount <= params.amountThreshold) return null;
    const payee = await ctx.getAccount(txn.payeeUpi);
    if (!payee?.createdAt) return null;
    const ageHours = (new Date(txn.timestamp) - new Date(payee.createdAt)) / 3_600_000;
    if (ageHours < 0 || ageHours >= params.maxAgeHours) return null;
    return {
      key: this.key,
      weight,
      detail: `${txn.payeeUpi} is ${ageHours.toFixed(1)}h old and received ${inr(txn.amount)}`,
    };
  },
};
