const MS_PER_MIN = 60_000;
const IST_OFFSET_MS = 5.5 * 60 * MS_PER_MIN;

/** Start of the look-back window ending at the txn. Windows are [start, txn.timestamp). */
export const windowStart = (txn, minutes) =>
  new Date(new Date(txn.timestamp).getTime() - minutes * MS_PER_MIN);

/** Hour of day (0-23) in Indian Standard Time, independent of the server's timezone. */
export function istHour(date) {
  return new Date(new Date(date).getTime() + IST_OFFSET_MS).getUTCHours();
}

export const inr = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/**
 * Note on counting: scoring happens BEFORE the txn is stored, so context queries never include
 * it. Rules that count "more than N in a window" therefore add 1 for the txn being scored.
 */
