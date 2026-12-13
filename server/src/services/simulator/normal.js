// Normal (legitimate) traffic generator.

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Relative activity by hour of day in IST: quiet overnight, busy late morning and evening.
const HOUR_WEIGHT = [
  0.15, 0.1, 0.1, 0.1, 0.15, 0.3, 0.5, 0.8, 1.0, 1.1, 1.2, 1.2, 1.3, 1.2, 1.1, 1.1, 1.2, 1.3, 1.4,
  1.4, 1.3, 1.0, 0.6, 0.3,
];
export const hourWeight = (istHourOfDay) => HOUR_WEIGHT[istHourOfDay];

export function fakeIp(rng) {
  // Documentation-only ranges (RFC 5737), so no address here belongs to a real network.
  return `${rng.pick(['198.51.100', '203.0.113'])}.${rng.int(1, 254)}`;
}

export const deviceFor = (pools, rng, upiId) => {
  const devs = pools.devicesByUpi.get(upiId);
  return devs?.length ? rng.pick(devs) : `dev-${upiId}`;
};

/** A stable set of "people they usually pay" per account, created on first use. */
function contactsOf(pools, rng, payer) {
  let c = pools.contacts.get(payer.upiId);
  if (!c) {
    const pick = (arr, n) => Array.from({ length: n }, () => rng.pick(arr));
    c = {
      people: pick(
        pools.personal.filter((a) => a.upiId !== payer.upiId),
        rng.int(3, 6),
      ),
      merchants: pick(pools.merchants, rng.int(3, 5)),
    };
    pools.contacts.set(payer.upiId, c);
  }
  return c;
}

/**
 * Per-payer pacing for ordinary customers. A real person does not make dozens of payments in
 * half an hour, so each account may make at most `maxRecent` payments per window. With the
 * defaults (4 per 30 min) normal traffic can never reach the velocity rule (> 5 in 10 min) or
 * the fan-out rule (> 5 payees in 30 min). That also caps how fast a ~200-account population
 * can produce normal traffic (about 0.35 txn/s); asking for more is throttled, not allowed to
 * break the cap, because rule-tripping 'normal' traffic would make the evaluation meaningless.
 *
 * `lock()` keeps accounts that are mid-attack out of normal traffic until the longest rule
 * window has passed.
 */
export function createCooldown({ windowMs = 30 * 60_000, maxRecent = 4 } = {}) {
  const seen = new Map();
  const locked = new Map();
  const count = (upi, now) => {
    const arr = (seen.get(upi) ?? []).filter((t) => now - t < windowMs);
    seen.set(upi, arr);
    return arr.length;
  };
  return {
    ok: (upi, now) => (locked.get(upi) ?? 0) <= now && count(upi, now) < maxRecent,
    record: (upi, now) => {
      if (!seen.has(upi)) seen.set(upi, []);
      seen.get(upi).push(now);
    },
    lock: (upi, untilMs) => locked.set(upi, Math.max(locked.get(upi) ?? 0, untilMs)),
  };
}

/** Returns null when every account is at its pacing cap, so the caller skips this tick. */
export function makeNormalTxn(pools, rng, cooldown, now = Date.now()) {
  let payer = null;
  for (let i = 0; i < 40 && !payer; i += 1) {
    const candidate = rng.pick(pools.personal);
    if (cooldown.ok(candidate.upiId, now)) payer = candidate;
  }
  if (!payer) return null;
  cooldown.record(payer.upiId, now);

  const contacts = contactsOf(pools, rng, payer);
  const base = {
    payerUpi: payer.upiId,
    deviceId: deviceFor(pools, rng, payer.upiId),
    ip: fakeIp(rng),
    city: payer.city,
    isFraudGroundTruth: false,
    fraudScenario: null,
  };

  // ~0.5% are legitimate but unusual big purchases (laptop, rent deposit). They are what makes
  // false positives possible, which keeps the evaluation honest.
  if (rng.chance(0.005)) {
    return {
      ...base,
      payeeUpi: rng.pick(pools.merchants).upiId,
      amount: rng.int(12, 40) * 1000,
      channel: rng.chance(0.5) ? 'qr' : 'intent',
    };
  }

  if (rng.chance(0.4)) {
    const merchant = rng.chance(0.9) ? rng.pick(contacts.merchants) : rng.pick(pools.merchants);
    return {
      ...base,
      payeeUpi: merchant.upiId,
      amount: clamp(Math.round(rng.logNormal(Math.log(220), 0.9)), 20, 5000),
      channel: rng.chance(0.6) ? 'qr' : 'intent',
    };
  }

  const friend = rng.chance(0.9) ? rng.pick(contacts.people) : rng.pick(pools.personal);
  return {
    ...base,
    payeeUpi: friend.upiId === payer.upiId ? rng.pick(contacts.people).upiId : friend.upiId,
    amount: clamp(Math.round(rng.logNormal(Math.log(350), 1.0)), 20, 5000),
    channel: rng.chance(0.05) ? 'collect' : 'p2p',
  };
}
