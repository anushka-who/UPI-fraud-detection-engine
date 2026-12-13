import { windowStart } from '../helpers.js';

export const fanInMule = {
  key: 'fan_in_mule',
  name: 'Fan-in (mule account)',
  description: 'One payee receives from many different payers in a short time.',
  defaults: { weight: 35, params: { maxPayers: 8, windowMinutes: 60 } },

  async evaluate(txn, ctx, { weight, params }) {
    // Merchants legitimately collect from many customers; only personal accounts are suspicious.
    const payee = await ctx.getAccount(txn.payeeUpi);
    if (payee?.accountType === 'merchant') return null;

    const since = windowStart(txn, params.windowMinutes);
    const recent = await ctx.getPayeeTxns(txn.payeeUpi, since, txn.timestamp);
    const payers = new Set(recent.map((t) => t.payerUpi));
    payers.add(txn.payerUpi);
    if (payers.size <= params.maxPayers) return null;
    return {
      key: this.key,
      weight,
      detail: `${txn.payeeUpi} received from ${payers.size} unique payers in ${params.windowMinutes} min (limit ${params.maxPayers})`,
    };
  },
};
