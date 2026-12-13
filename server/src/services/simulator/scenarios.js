import { CITIES } from '../../utils/data.js';
import { deviceFor, fakeIp } from './normal.js';

/**
 * Each scenario returns a list of events: { delayMs, input }. Inputs are plain transaction
 * bodies labelled with ground truth. They are submitted through the same service as
 * POST /api/transactions, so the engine cannot tell them from real traffic.
 *
 * Several scenarios include a "stealth" variant that stays under the rule thresholds. A
 * detector that catches 100% of synthetic fraud usually means the generator is too easy.
 */

const MS_PER_HOUR = 3_600_000;
const IST_OFFSET_MS = 5.5 * MS_PER_HOUR;

const fraud = (scenario, input) => ({
  ...input,
  ip: input.ip,
  isFraudGroundTruth: true,
  fraudScenario: scenario,
});

const attackerDevice = (rng) =>
  `dev-atk${Array.from({ length: 8 }, () => rng.int(0, 15).toString(16)).join('')}`;

const otherCity = (rng, city) => rng.pick(CITIES.filter((c) => c !== city));

/** Most recent moment that falls at the given IST time, never in the future. */
export function lastIstTime(now, hour, minute) {
  const istNow = new Date(now + IST_OFFSET_MS);
  const target = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    hour,
    minute,
  );
  let utc = target - IST_OFFSET_MS;
  if (utc > now) utc -= 24 * MS_PER_HOUR;
  return utc;
}

function accountTakeover(pools, rng, now) {
  const victim = rng.pick(pools.personal);
  const stealth = rng.chance(0.2);
  const attackerDev = attackerDevice(rng);
  const ip = fakeIp(rng);
  // Real attacks are timed for the small hours; stealth ones blend into the daytime.
  const t0 = stealth ? now : lastIstTime(now, 2, rng.int(0, 40));
  const n = stealth ? 1 : rng.int(1, 2);
  return Array.from({ length: n }, (_, i) => ({
    delayMs: i * rng.int(600, 1500),
    input: fraud('account_takeover', {
      payerUpi: victim.upiId,
      payeeUpi: rng.pick(pools.mules.length ? pools.mules : pools.personal).upiId,
      amount: stealth ? rng.int(60, 95) * 100 : rng.int(15, 48) * 1000,
      channel: 'p2p',
      deviceId: attackerDev,
      ip,
      city: victim.city,
      timestamp: new Date(t0 + i * 90_000),
    }),
  }));
}

function muleFanIn(pools, rng) {
  const mule = pools.mules.length ? rng.pick(pools.mules) : rng.pick(pools.personal);
  const victims = new Set();
  const want = rng.int(10, 13);
  let guard = 0;
  while (victims.size < want && guard++ < 200) {
    const v = rng.pick(pools.personal);
    if (v.upiId !== mule.upiId) victims.add(v);
  }
  const events = [...victims].map((v, i) => ({
    delayMs: i * rng.int(150, 450),
    input: fraud('mule_fan_in', {
      payerUpi: v.upiId,
      payeeUpi: mule.upiId,
      amount: rng.int(80, 150) * 100,
      channel: rng.chance(0.5) ? 'qr' : 'p2p',
      deviceId: deviceFor(pools, rng, v.upiId),
      ip: fakeIp(rng),
      city: v.city,
    }),
  }));
  // Fast cash-out: the mule immediately forwards the pooled money to fresh accounts.
  const base = events.length * 400 + 800;
  for (let i = 0; i < 3; i += 1) {
    events.push({
      delayMs: base + i * rng.int(400, 900),
      input: fraud('mule_fan_in', {
        payerUpi: mule.upiId,
        payeeUpi: rng.pick(pools.personal).upiId,
        amount: rng.int(20, 45) * 1000,
        channel: 'p2p',
        deviceId: deviceFor(pools, rng, mule.upiId),
        ip: fakeIp(rng),
        city: mule.city,
      }),
    });
  }
  return events;
}

function smurfing(pools, rng) {
  const payer = rng.pick(pools.personal);
  const collector = rng.pick(pools.personal.filter((a) => a.upiId !== payer.upiId));
  const device = deviceFor(pools, rng, payer.upiId);
  return Array.from({ length: rng.int(4, 5) }, (_, i) => ({
    delayMs: i * rng.int(500, 1200),
    input: fraud('smurfing', {
      payerUpi: payer.upiId,
      payeeUpi: collector.upiId,
      // 90-100% of the ₹50,000 monitoring limit.
      amount: rng.int(45_000, 49_900),
      channel: 'p2p',
      deviceId: device,
      ip: fakeIp(rng),
      city: payer.city,
    }),
  }));
}

function rapidBurst(pools, rng) {
  const payer = rng.pick(pools.personal);
  const device = deviceFor(pools, rng, payer.upiId);
  const targets = pools.personal.filter((a) => a.upiId !== payer.upiId);
  return Array.from({ length: rng.int(8, 11) }, (_, i) => ({
    delayMs: i * rng.int(120, 350),
    input: fraud('rapid_burst', {
      payerUpi: payer.upiId,
      payeeUpi: rng.pick(targets).upiId,
      amount: rng.int(2, 30) * 100,
      channel: 'p2p',
      deviceId: device,
      ip: fakeIp(rng),
      city: payer.city,
    }),
  }));
}

function collectScam(pools, rng) {
  const victim = rng.pick(pools.personal);
  const device = deviceFor(pools, rng, victim.upiId);
  const scammers = new Set();
  while (scammers.size < rng.int(4, 5)) {
    const s = rng.pick(pools.personal);
    if (s.upiId !== victim.upiId) scammers.add(s);
  }
  // Fake "refund"/"prize" collect requests for amounts big enough to hurt.
  return [...scammers].map((s, i) => ({
    delayMs: i * rng.int(400, 900),
    input: fraud('collect_scam', {
      payerUpi: victim.upiId,
      payeeUpi: s.upiId,
      amount: rng.int(90, 180) * 100,
      channel: 'collect',
      deviceId: device,
      ip: fakeIp(rng),
      city: victim.city,
    }),
  }));
}

function impossibleTravel(pools, rng, now) {
  const victim = rng.pick(pools.personal);
  const stealth = rng.chance(0.2);
  const faraway = otherCity(rng, victim.city);
  const dev = attackerDevice(rng);
  return [
    {
      // The genuine owner pays something ordinary from home. Not fraud, so unlabelled.
      delayMs: 0,
      input: {
        payerUpi: victim.upiId,
        payeeUpi: rng.pick(pools.merchants).upiId,
        amount: rng.int(2, 20) * 100,
        channel: 'qr',
        deviceId: deviceFor(pools, rng, victim.upiId),
        ip: fakeIp(rng),
        city: victim.city,
        timestamp: new Date(now - 8 * 60_000),
        isFraudGroundTruth: false,
        fraudScenario: null,
      },
    },
    // Minutes later the same account is used from another city, on a device never seen before.
    ...Array.from({ length: stealth ? 1 : 2 }, (_, i) => ({
      delayMs: 900 + i * 900,
      input: fraud('impossible_travel', {
        payerUpi: victim.upiId,
        payeeUpi: rng.pick(pools.personal.filter((a) => a.upiId !== victim.upiId)).upiId,
        amount: stealth ? rng.int(12, 19) * 100 : rng.int(105, 250) * 100,
        channel: 'p2p',
        deviceId: dev,
        ip: fakeIp(rng),
        city: faraway,
        timestamp: new Date(now - (3 - i) * 60_000),
      }),
    })),
  ];
}

export const SCENARIO_BUILDERS = {
  account_takeover: accountTakeover,
  mule_fan_in: muleFanIn,
  smurfing,
  rapid_burst: rapidBurst,
  collect_scam: collectScam,
  impossible_travel: impossibleTravel,
};

export const SCENARIO_NAMES = Object.keys(SCENARIO_BUILDERS);

export function buildScenario(name, pools, rng, now = Date.now()) {
  const build = SCENARIO_BUILDERS[name];
  if (!build) throw new Error(`Unknown scenario: ${name}`);
  return build(pools, rng, now);
}
