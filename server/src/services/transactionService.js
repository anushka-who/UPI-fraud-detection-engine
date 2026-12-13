import { randomUUID } from 'node:crypto';
import { Account, Alert, Device, Transaction } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { scoreWithDb } from './scoring/index.js';
import { broadcast } from './stream.js';
import { round2 } from '../utils/prng.js';

/**
 * The single path every transaction takes, whether it arrives via POST /api/transactions or
 * from the simulator: score -> store -> alert -> update baselines -> broadcast.
 */
export async function processTransaction(input) {
  const accounts = await Account.find({ upiId: { $in: [input.payerUpi, input.payeeUpi] } })
    .select('upiId city')
    .lean();
  const payer = accounts.find((a) => a.upiId === input.payerUpi);
  if (!payer) throw new HttpError(422, 'UNKNOWN_PAYER', `Unknown payer account ${input.payerUpi}`);
  if (!accounts.some((a) => a.upiId === input.payeeUpi)) {
    throw new HttpError(422, 'UNKNOWN_PAYEE', `Unknown payee account ${input.payeeUpi}`);
  }

  const txn = {
    txnId: randomUUID(),
    payerUpi: input.payerUpi,
    payeeUpi: input.payeeUpi,
    amount: round2(input.amount),
    timestamp: input.timestamp ?? new Date(),
    channel: input.channel,
    deviceId: input.deviceId,
    ip: input.ip,
    city: input.city ?? payer.city,
    isFraudGroundTruth: Boolean(input.isFraudGroundTruth),
    fraudScenario: input.fraudScenario ?? null,
  };

  // Scored BEFORE insert, so the rules' look-back queries never see this txn.
  const { riskScore, status, triggeredRules } = await scoreWithDb(txn);
  const doc = await Transaction.create({ ...txn, riskScore, status, triggeredRules });
  const transaction = doc.toObject();

  let alert = null;
  if (status !== 'approved') {
    alert = (
      await Alert.create({
        txnId: txn.txnId,
        riskScore,
        reasons: triggeredRules,
        payerUpi: txn.payerUpi,
        payeeUpi: txn.payeeUpi,
        amount: txn.amount,
        txnStatus: status,
      })
    ).toObject();
  } else {
    await recordApprovedActivity(txn);
  }

  broadcast('transaction', transaction);
  if (alert) broadcast('alert', alert);
  return { transaction, alert };
}

/**
 * Only approved payments teach the system what "normal" looks like. If flagged/blocked ones
 * counted, a fraudster's first big transfer would raise the payer's average and register the
 * attacker's device as trusted, blinding the rules to the next attempt.
 */
async function recordApprovedActivity(txn) {
  await Promise.all([
    // Pipeline update = atomic rolling mean using the pre-update txnCount.
    Account.updateOne({ upiId: txn.payerUpi }, [
      {
        $set: {
          avgTxnAmount: {
            $round: [
              {
                $divide: [
                  { $add: [{ $multiply: ['$avgTxnAmount', '$txnCount'] }, txn.amount] },
                  { $add: ['$txnCount', 1] },
                ],
              },
              2,
            ],
          },
          txnCount: { $add: ['$txnCount', 1] },
        },
      },
    ]),
    Device.updateOne(
      { deviceId: txn.deviceId, upiId: txn.payerUpi },
      {
        $setOnInsert: { firstSeenAt: txn.timestamp },
        $max: { lastSeenAt: txn.timestamp },
      },
      { upsert: true },
    ),
  ]);
}
