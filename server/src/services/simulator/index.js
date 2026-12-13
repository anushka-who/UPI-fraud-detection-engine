import { createRng } from '../../utils/prng.js';
import { processTransaction } from '../transactionService.js';
import { istHour } from '../scoring/helpers.js';
import { loadPools, MIN_ACCOUNTS } from './pools.js';
import { makeNormalTxn, createCooldown, hourWeight } from './normal.js';
import { buildScenario, SCENARIO_NAMES } from './scenarios.js';
import { HttpError } from '../../middleware/error.js';

const DEFAULT_CONFIG = { fraudRate: 0.03, txnsPerSecond: 2 };

/**
 * Drives synthetic traffic through the same processTransaction() as the public API.
 * Fraud share is steered by a running ratio: whenever fraudulent txns fall below the target
 * share of everything emitted so far, the next tick starts a fraud scenario (a burst of
 * labelled txns); otherwise it emits one normal txn.
 */
export class Simulator {
  constructor({
    rng = createRng(Date.now() % 2 ** 31),
    submit = processTransaction,
    timeScale = 1,
  } = {}) {
    this.timeScale = timeScale; // tests set this near 0 to skip real-time delays
    this.rng = rng;
    this.submit = submit;
    this.config = { ...DEFAULT_CONFIG };
    this.running = false;
    this.pools = null;
    this.cooldown = createCooldown();
    this.timer = null;
    this.pending = new Set(); // timers for scheduled scenario events
    // Serial queue: each txn is fully scored and stored before the next starts, so later txns
    // always see earlier ones (as they would in real traffic spaced seconds apart).
    this.queue = Promise.resolve();
    this.resetStats();
  }

  resetStats() {
    this.stats = { emitted: 0, fraudEmitted: 0, errors: 0, lastError: null, byScenario: {} };
    this.startedAt = null;
  }

  async ensurePools() {
    if (!this.pools) {
      this.pools = await loadPools();
      if (this.pools.all.length < MIN_ACCOUNTS) {
        this.pools = null;
        throw new HttpError(409, 'NOT_SEEDED', 'No accounts found. Run `npm run seed` first.');
      }
    }
    return this.pools;
  }

  async start() {
    if (this.running) return this.status();
    this.pools = null; // reload accounts in case the seed changed
    await this.ensurePools();
    this.running = true;
    this.startedAt = new Date();
    this.scheduleTick();
    return this.status();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
    for (const t of this.pending) clearTimeout(t);
    this.pending.clear();
    return this.status();
  }

  setConfig(patch) {
    this.config = { ...this.config, ...patch };
    return this.status();
  }

  scheduleTick() {
    if (!this.running) return;
    // Poisson arrivals: exponential gaps around the mean, scaled by time-of-day activity.
    const weight = hourWeight(istHour(new Date()));
    const mean = 1000 / (this.config.txnsPerSecond * weight);
    const gap = -Math.log(1 - this.rng.next()) * mean;
    this.timer = setTimeout(() => this.tick(), Math.min(gap, 10_000));
  }

  async tick() {
    if (!this.running) return;
    try {
      const { emitted, fraudEmitted } = this.stats;
      const behind = emitted === 0 ? false : fraudEmitted / emitted < this.config.fraudRate;
      if (this.config.fraudRate > 0 && behind) {
        this.runScenario(this.rng.pick(SCENARIO_NAMES));
      } else {
        await this.emit(makeNormalTxn(this.pools, this.rng, this.cooldown));
      }
    } catch (err) {
      this.recordError(err);
    }
    this.scheduleTick();
  }

  /** Schedule all events of one scenario. Returns how many txns were queued. */
  runScenario(name) {
    const events = buildScenario(name, this.pools, this.rng, Date.now());
    for (const ev of events) {
      // Count fraud at scheduling time so the ratio steering sees the whole burst at once.
      this.stats.emitted += 1;
      if (ev.input.isFraudGroundTruth) {
        this.stats.fraudEmitted += 1;
        this.stats.byScenario[name] = (this.stats.byScenario[name] ?? 0) + 1;
      }
      const t = setTimeout(() => {
        this.pending.delete(t);
        this.submitSafe(ev.input);
      }, ev.delayMs * this.timeScale);
      this.pending.add(t);
    }
    return events.length;
  }

  /** Manual injection from the admin UI. Works whether or not the loop is running. */
  async inject(name) {
    await this.ensurePools();
    const queued = this.runScenario(name);
    return { scenario: name, queued };
  }

  async emit(input) {
    this.stats.emitted += 1;
    await this.submitSafe(input);
  }

  submitSafe(input) {
    const job = this.queue.then(() => this.submit(input)).catch((err) => this.recordError(err));
    this.queue = job;
    return job;
  }

  /** Resolves once every scheduled event has been submitted and processed. */
  async idle() {
    while (this.pending.size > 0) await new Promise((r) => setTimeout(r, 5));
    await this.queue;
  }

  recordError(err) {
    this.stats.errors += 1;
    this.stats.lastError = err.message;
    if (process.env.NODE_ENV !== 'test') console.error('[simulator]', err.message);
  }

  status() {
    return {
      running: this.running,
      config: { ...this.config },
      scenarios: SCENARIO_NAMES,
      startedAt: this.startedAt,
      stats: { ...this.stats, byScenario: { ...this.stats.byScenario } },
      scheduledEvents: this.pending.size,
    };
  }
}

export const simulator = new Simulator();
