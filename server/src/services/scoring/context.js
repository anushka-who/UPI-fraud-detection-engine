import { Transaction, Account, Device } from '../../models/index.js';

/**
 * Query interface the rules depend on. Rules never touch Mongoose directly, so unit tests pass a
 * plain fake object with the same methods.
 *
 *   getPayerTxns(upi, from, to)   txns where payerUpi = upi, from <= timestamp < to
 *   getPayeeTxns(upi, from, to)   txns where payeeUpi = upi, from <= timestamp < to
 *   getAccount(upi)               { createdAt, avgTxnAmount, txnCount, accountType } | null
 *   hasDevice(upi, deviceId, before)      device seen for this payer before `before`
 *   hasPaidPayee(payer, payee, before)    an earlier non-blocked payment payer -> payee exists
 *   getKnownPayees(payer, before)         Set of payees paid (non-blocked) before `before`
 *
 * Every query is bounded by `to`/`before` (the scored txn's own timestamp) so re-running a
 * historical txn sees exactly what the engine saw at the time.
 *
 * Index use: getPayerTxns/hasPaidPayee/getKnownPayees -> (payerUpi, timestamp);
 * getPayeeTxns -> (payeeUpi, timestamp); getAccount -> unique upiId; hasDevice -> (deviceId, upiId).
 */
const TXN_FIELDS = 'payerUpi payeeUpi amount timestamp channel deviceId city -_id';

export function createDbContext() {
  return {
    getPayerTxns: (upi, from, to) =>
      Transaction.find({ payerUpi: upi, timestamp: { $gte: from, $lt: to } })
        .select(TXN_FIELDS)
        .lean(),

    getPayeeTxns: (upi, from, to) =>
      Transaction.find({ payeeUpi: upi, timestamp: { $gte: from, $lt: to } })
        .select(TXN_FIELDS)
        .lean(),

    getAccount: (upi) =>
      Account.findOne({ upiId: upi })
        .select('createdAt avgTxnAmount txnCount accountType -_id')
        .lean(),

    hasDevice: async (upi, deviceId, before) =>
      Boolean(await Device.exists({ upiId: upi, deviceId, firstSeenAt: { $lt: before } })),

    hasPaidPayee: async (payer, payee, before) =>
      Boolean(
        await Transaction.exists({
          payerUpi: payer,
          payeeUpi: payee,
          timestamp: { $lt: before },
          status: { $ne: 'blocked' },
        }),
      ),

    getKnownPayees: async (payer, before) => {
      const payees = await Transaction.distinct('payeeUpi', {
        payerUpi: payer,
        timestamp: { $lt: before },
        status: { $ne: 'blocked' },
      });
      return new Set(payees);
    },
  };
}
