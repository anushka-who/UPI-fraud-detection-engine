import { z } from 'zod';
import { CHANNELS, TXN_STATUSES, ALERT_STATUSES } from '../models/index.js';

const upiId = z
  .string()
  .trim()
  .toLowerCase()
  .max(100)
  .regex(/^[a-z0-9._-]{2,64}@[a-z]{2,32}$/, 'Invalid UPI ID');

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const MAX_AGE_MS = 7 * 86_400_000;

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

export const createTransactionBody = z
  .object({
    payerUpi: upiId,
    payeeUpi: upiId,
    amount: z
      .number()
      .positive()
      .max(10_000_000)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, {
        message: 'At most 2 decimal places',
      }),
    channel: z.enum(CHANNELS),
    deviceId: z.string().trim().min(1).max(100),
    ip: z.string().trim().max(64).optional(),
    city: z.string().trim().min(1).max(64).optional(),
    // Optional: lets simulators and replays set the event time. Bounded to stop absurd values.
    timestamp: z.coerce
      .date()
      .refine((d) => d.getTime() <= Date.now() + 60_000, 'timestamp cannot be in the future')
      .refine((d) => d.getTime() >= Date.now() - MAX_AGE_MS, 'timestamp older than 7 days')
      .optional(),
    // Ground-truth labels are only honoured for admins (see transactions controller).
    isFraudGroundTruth: z.boolean().optional(),
    fraudScenario: z.string().trim().max(50).nullable().optional(),
  })
  .strict()
  .refine((t) => t.payerUpi !== t.payeeUpi, {
    message: 'payer and payee must differ',
    path: ['payeeUpi'],
  });

export const listTransactionsQuery = z.object({
  status: z.enum(TXN_STATUSES).optional(),
  payerUpi: upiId.optional(),
  payeeUpi: upiId.optional(),
  minAmount: z.coerce.number().min(0).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  ...pagination,
});

export const txnIdParams = z.object({ txnId: z.string().uuid() });
export const upiParams = z.object({ upiId });
export const idParams = z.object({ id: objectId });

export const listAlertsQuery = z.object({
  status: z.enum(ALERT_STATUSES).optional(),
  sort: z.enum(['score', 'newest']).default('score'),
  ...pagination,
});

export const patchAlertBody = z
  .object({
    status: z.enum(ALERT_STATUSES).optional(),
    notes: z.string().max(2000).optional(),
    assignedTo: z.union([z.literal('me'), z.null()]).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update' });

export const ruleKeyParams = z.object({ key: z.string().regex(/^[a-z_]{3,50}$/) });

export const putRuleBody = z
  .object({
    weight: z.number().int().min(1).max(100).optional(),
    enabled: z.boolean().optional(),
    params: z.record(z.string(), z.number().finite().min(0)).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update' });

export const putSettingsBody = z
  .object({
    flaggedFrom: z.number().int().min(1).max(100),
    blockedFrom: z.number().int().min(1).max(100),
  })
  .strict()
  .refine((s) => s.flaggedFrom < s.blockedFrom, {
    message: 'flaggedFrom must be lower than blockedFrom',
    path: ['flaggedFrom'],
  });

export const timeseriesQuery = z.object({ interval: z.enum(['hour', 'day']).default('hour') });

export const SCENARIOS = [
  'account_takeover',
  'mule_fan_in',
  'smurfing',
  'rapid_burst',
  'collect_scam',
  'impossible_travel',
];
export const injectBody = z.object({ scenario: z.enum(SCENARIOS) }).strict();
export const simulatorConfigBody = z
  .object({
    fraudRate: z.number().min(0).max(1).optional(),
    txnsPerSecond: z.number().min(0.1).max(20).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update' });
