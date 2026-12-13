import { windowStart } from '../helpers.js';

export const collectAbuse = {
  key: 'collect_abuse',
  name: 'Collect-request abuse',
  description:
    'Payer is hit by several collect requests from payees they have never paid (fake "refund" scams).',
  defaults: { weight: 25, params: { minRequests: 3, windowMinutes: 30 } },

  async evaluate(txn, ctx, { weight, params }) {
    if (txn.channel !== 'collect') return null;
    const since = windowStart(txn, params.windowMinutes);
    const [recent, known] = await Promise.all([
      ctx.getPayerTxns(txn.payerUpi, since, txn.timestamp),
      // "Unknown" = never paid before the window opened.
      ctx.getKnownPayees(txn.payerUpi, since),
    ]);
    const unknownRequests = recent.filter((t) => t.channel === 'collect' && !known.has(t.payeeUpi));
    const requesters = new Set(unknownRequests.map((t) => t.payeeUpi));
    let requests = unknownRequests.length;
    if (!known.has(txn.payeeUpi)) {
      requests += 1; // this txn
      requesters.add(txn.payeeUpi);
    }
    if (requests < params.minRequests) return null;
    return {
      key: this.key,
      weight,
      detail: `${requests} collect requests from ${requesters.size} unknown payee(s) in ${params.windowMinutes} min`,
    };
  },
};
