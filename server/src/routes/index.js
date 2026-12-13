import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import * as S from '../schemas/index.js';
import * as auth from '../controllers/authController.js';
import * as txns from '../controllers/transactionController.js';
import * as alerts from '../controllers/alertController.js';
import * as accounts from '../controllers/accountController.js';
import * as rules from '../controllers/ruleController.js';
import * as stats from '../controllers/statsController.js';
import * as sim from '../controllers/simulatorController.js';
import { addClient } from '../services/stream.js';

// Express 4 does not catch rejected promises from async handlers; wrap so they reach the
// central error handler instead of hanging the request.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const admin = requireRole('admin');
const router = Router();

// Auth
router.post('/auth/login', loginLimiter, validate({ body: S.loginBody }), wrap(auth.login));
router.get('/auth/me', authenticate, wrap(auth.me));

// Everything below needs a valid token (analyst or admin).
router.use(authenticate);

// Transactions
router.post('/transactions', validate({ body: S.createTransactionBody }), wrap(txns.create));
router.get('/transactions', validate({ query: S.listTransactionsQuery }), wrap(txns.list));
router.get('/transactions/:txnId', validate({ params: S.txnIdParams }), wrap(txns.getOne));

// Alerts
router.get('/alerts', validate({ query: S.listAlertsQuery }), wrap(alerts.list));
router.get('/alerts/:id', validate({ params: S.idParams }), wrap(alerts.getOne));
router.patch(
  '/alerts/:id',
  validate({ params: S.idParams, body: S.patchAlertBody }),
  wrap(alerts.patch),
);

// Accounts
router.get('/accounts/:upiId', validate({ params: S.upiParams }), wrap(accounts.getOne));

// Rules and settings: anyone signed in can read, only admins can write.
router.get('/rules', wrap(rules.listRules));
router.put(
  '/rules/:key',
  admin,
  validate({ params: S.ruleKeyParams, body: S.putRuleBody }),
  wrap(rules.updateRule),
);
router.get('/settings', wrap(rules.getSettings));
router.put('/settings', admin, validate({ body: S.putSettingsBody }), wrap(rules.putSettings));

// Stats
router.get('/stats/overview', wrap(stats.overview));
router.get('/stats/timeseries', validate({ query: S.timeseriesQuery }), wrap(stats.timeseries));
router.get('/stats/top-risky-accounts', wrap(stats.topRiskyAccounts));
router.get('/stats/evaluation', wrap(stats.evaluation));

// Simulator (admin only)
router.get('/simulator/status', admin, wrap(sim.status));
router.post('/simulator/start', admin, wrap(sim.start));
router.post('/simulator/stop', admin, wrap(sim.stop));
router.put('/simulator/config', admin, validate({ body: S.simulatorConfigBody }), wrap(sim.config));
router.post('/simulator/inject', admin, validate({ body: S.injectBody }), wrap(sim.inject));

// Live stream (SSE). Client sends the Bearer token via fetch, not EventSource.
router.get('/stream', (req, res) => addClient(req, res));

export default router;
