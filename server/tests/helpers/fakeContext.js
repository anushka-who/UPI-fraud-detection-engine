/**
 * In-memory fake of the scoring context for rule unit tests. Seed it with plain arrays;
 * it applies the same time-window semantics as the Mongo-backed context.
 */
export function makeCtx({
  txns = [],
  accounts = {},
  devices = [], // [{ upiId, deviceId }]
} = {}) {
  const t = (d) => new Date(d).getTime();
  return {
    getPayerTxns: async (upi, from, to) =>
      txns.filter((x) => x.payerUpi === upi && t(x.timestamp) >= t(from) && t(x.timestamp) < t(to)),
    getPayeeTxns: async (upi, from, to) =>
      txns.filter((x) => x.payeeUpi === upi && t(x.timestamp) >= t(from) && t(x.timestamp) < t(to)),
    getAccount: async (upi) => accounts[upi] ?? null,
    hasDevice: async (upi, deviceId) =>
      devices.some((d) => d.upiId === upi && d.deviceId === deviceId),
    hasPaidPayee: async (payer, payee, before) =>
      txns.some((x) => x.payerUpi === payer && x.payeeUpi === payee && t(x.timestamp) < t(before)),
    getKnownPayees: async (payer, before) =>
      new Set(
        txns
          .filter((x) => x.payerUpi === payer && t(x.timestamp) < t(before))
          .map((x) => x.payeeUpi),
      ),
  };
}

export const NOW = new Date('2026-06-15T10:00:00.000Z'); // 15:30 IST, a normal daytime hour
export const minutesAgo = (m, from = NOW) => new Date(from.getTime() - m * 60_000);

export function makeTxn(overrides = {}) {
  return {
    payerUpi: 'rahul.k@okaxis',
    payeeUpi: 'priya.s@oksbi',
    amount: 500,
    timestamp: NOW,
    channel: 'p2p',
    deviceId: 'dev-known',
    city: 'Bengaluru',
    ...overrides,
  };
}
