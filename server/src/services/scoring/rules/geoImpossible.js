import { windowStart } from '../helpers.js';

export const geoImpossible = {
  key: 'geo_impossible',
  name: 'Impossible travel',
  description: 'Payer transacts from a different city than a recent transaction.',
  // Simplification from the brief: any different city inside the window counts. A real system
  // would compare great-circle distance against feasible travel speed.
  defaults: { weight: 30, params: { windowMinutes: 30 } },

  async evaluate(txn, ctx, { weight, params }) {
    if (!txn.city) return null;
    const since = windowStart(txn, params.windowMinutes);
    const recent = await ctx.getPayerTxns(txn.payerUpi, since, txn.timestamp);
    const other = recent.find((t) => t.city && t.city !== txn.city);
    if (!other) return null;
    const minutes = Math.max(
      1,
      Math.round((new Date(txn.timestamp) - new Date(other.timestamp)) / 60_000),
    );
    return {
      key: this.key,
      weight,
      detail: `Payer was in ${other.city} ${minutes} min ago, now in ${txn.city}`,
    };
  },
};
