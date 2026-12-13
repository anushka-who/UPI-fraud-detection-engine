# UPI Fraud Detection Engine

A MERN app that ingests simulated UPI transactions, scores each one for fraud risk in real time with an explainable rule engine, and gives analysts a dashboard to review, confirm or dismiss alerts.

All data is synthetic. No real UPI IDs, phone numbers or bank data are used, and nothing talks to a real payment system.

## What it does

- **11-rule scoring engine.** Every score lists the rules that fired, their weights and a plain-English reason.
- **Traffic simulator** with normal traffic plus six fraud scenarios, each tagged with a ground-truth label.
- **Analyst workflow:** live feed (Server-Sent Events), alert queue, alert and account detail, confirm fraud or mark false positive.
- **Admin tools:** edit rule weights, thresholds and decision cut-offs; start, stop and steer the simulator.
- **Evaluation page:** precision, recall, false-positive rate, confusion matrix and per-scenario detection, measured against the simulator's labels.
- **Auth:** JWT, `admin` and `analyst` roles enforced in server middleware.

## Architecture

```
 React (Vite, Tailwind, TanStack Query, Recharts)
        |  REST + SSE (Bearer JWT)
        v
 Express API ──► zod validation ──► role guard
        |
        ├── transactionService.processTransaction()   <── also used by the simulator
        |        1. check payer/payee exist
        |        2. scoreWithDb(): 11 rules, each a bounded, indexed Mongo lookup
        |        3. save Transaction  4. create Alert if flagged/blocked
        |        5. update baselines (approved only)   6. broadcast over SSE
        v
 MongoDB: users, accounts, devices, transactions, alerts, rules, settings
```

The scoring engine is a pure function of `(txn, context, enabled rules)`. The database context is injected, so rule unit tests use a fake and the same engine can be re-run for evaluation.

## Setup

Prerequisites: Node.js 20+, npm, and MongoDB (Docker or Atlas).

```powershell
git clone https://github.com/anushka-who/UPI-fraud-detection-engine.git
cd UPI-fraud-detection-engine
npm install
copy server\.env.example server\.env
```

Edit `server/.env`: set `JWT_SECRET` (32+ random characters), `ADMIN_PASSWORD` and `ANALYST_PASSWORD`. Never commit this file.

Start MongoDB, either way:

```powershell
docker compose up -d
```

or use an Atlas cluster and paste its `mongodb+srv://` string into `MONGODB_URI`.

Then seed and run:

```powershell
npm run seed
npm run dev
```

- Client: http://localhost:5173
- API: http://localhost:4000 (`GET /api/health`)
- Log in as `admin@example.com` or `analyst@example.com` with the passwords from your `.env`.
- Admin, **Simulator** page: press Start to watch traffic flow into the live feed.

`npm run seed` is idempotent. Run it as often as you like.

### Scripts

| Command                            | What it does                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`                      | Server and client together                                                           |
| `npm test`                         | Server tests (real Mongo test database `upi_fraud_test`) and client tests            |
| `npm run lint` / `npm run format`  | ESLint / Prettier                                                                    |
| `npm run evaluate -- --txns 20000` | Reproducible evaluation run, writes `docs/evaluation-results.json`                   |
| `npm run benchmark`                | Scoring latency on 100,000 stored transactions, writes `docs/benchmark-results.json` |
| `npm run build`                    | Production client build                                                              |

`evaluate` and `benchmark` wipe `MONGODB_URI_TEST` only. They refuse to run if it equals `MONGODB_URI`.

## Fraud rules

Weights are summed and capped at 100. Defaults: below 40 is `approved`, 40 to 69 is `flagged`, 70 and above is `blocked`. Flagged and blocked transactions create an alert. Weights, thresholds and cut-offs are editable by admins.

| Key                      | Fires when                                                                   | Default weight |
| ------------------------ | ---------------------------------------------------------------------------- | -------------- |
| `velocity_payer`         | Payer made more than 5 txns in 10 min                                        | 25             |
| `high_amount`            | Amount above 5x the payer's average, or above ₹50,000                        | 30             |
| `new_device_high_amount` | Device never seen for this payer and amount above ₹10,000                    | 30             |
| `new_payee_high_amount`  | First payment to this payee and amount above ₹10,000                         | 20             |
| `odd_hours`              | 01:00 to 04:00 IST and amount above ₹10,000                                  | 15             |
| `fan_out`                | Payer sends to more than 5 distinct payees in 30 min                         | 30             |
| `fan_in_mule`            | Payee receives from more than 8 distinct payers in 60 min (merchants exempt) | 35             |
| `structuring`            | 3+ txns in 60 min, each at 90 to 100% of the limit                           | 30             |
| `geo_impossible`         | Different city within 30 min of the previous txn                             | 30             |
| `collect_abuse`          | Payer gets 3+ collect requests from unknown payees in 30 min                 | 25             |
| `new_account_activity`   | Payee account under 24 h old receiving above ₹20,000                         | 20             |

## Evaluation (real run)

Produced by `npm run evaluate -- --txns 20000` (seed 42, fraud rate 3%, default weights). The raw output is in [`docs/evaluation-results.json`](docs/evaluation-results.json).

| Metric                  | Value                       |
| ----------------------- | --------------------------- |
| Transactions evaluated  | 20,000 (603 labelled fraud) |
| True / false positives  | 478 / 76                    |
| False / true negatives  | 125 / 19,321                |
| **Precision**           | **86.3%**                   |
| **Recall**              | **79.3%**                   |
| **False-positive rate** | **0.39%**                   |
| F1                      | 82.6%                       |

| Scenario          | Fraud txns | Caught (flagged or blocked) | Detection |
| ----------------- | ---------- | --------------------------- | --------- |
| collect_scam      | 86         | 81                          | 94%       |
| impossible_travel | 30         | 26                          | 87%       |
| mule_fan_in       | 245        | 212                         | 87%       |
| smurfing          | 64         | 49                          | 77%       |
| account_takeover  | 23         | 17                          | 74%       |
| rapid_burst       | 155        | 93                          | 60%       |

**How to read this honestly**

- The ground-truth labels come from the same simulator that generates the fraud. The numbers show how well the rules catch these six synthetic patterns. They do not predict performance on real UPI traffic.
- The simulator includes stealthy variants and about 0.5% legitimate large purchases, so neither misses nor false alarms are zero.
- Misses are structural. `rapid_burst` is weakest because the velocity rule needs more than 5 txns in 10 minutes, so the first five payments of a burst cannot fire it. Early victims of a mule ring and the first transfers of a smurfing run are missed for the same reason: no rule can know yet.
- I did not tune weights to these labels. Fitting weights to labels produced by the simulator that also generates the fraud would raise the scores without improving the engine. Defaults are the project brief's.
- An earlier run showed a ~70% false-positive rate. The cause was a simulator bug (unpaced "normal" payers triggering velocity rules), not the rules. It was fixed in the simulator and a regression test covers it.

## Scoring performance

Measured by `npm run benchmark` on a database of **100,000** transactions (MongoDB 9.0 on a laptop, 1,000 scored transactions with a mix of amounts and devices):

| mean    | p50     | p95     | p99     | max      |
| ------- | ------- | ------- | ------- | -------- |
| 3.49 ms | 3.12 ms | 5.90 ms | 9.36 ms | 24.46 ms |

The three look-back query shapes were confirmed to use index scans (`explain`). Results are in [`docs/benchmark-results.json`](docs/benchmark-results.json). This is one machine and a synthetic history, so treat it as indicative.

## API summary

All under `/api`, JSON. Errors have the shape `{ "error": { "code", "message", "details?" } }`. Every body and query is validated with zod.

| Area               | Endpoints                                                                                     | Access                       |
| ------------------ | --------------------------------------------------------------------------------------------- | ---------------------------- |
| Auth               | `POST /auth/login`, `GET /auth/me`                                                            | public (login), any user     |
| Transactions       | `POST /transactions`, `GET /transactions`, `GET /transactions/:txnId`                         | analyst, admin               |
| Alerts             | `GET /alerts`, `GET /alerts/:id`, `PATCH /alerts/:id`                                         | analyst, admin               |
| Accounts           | `GET /accounts/:upiId`                                                                        | analyst, admin               |
| Rules and settings | `GET /rules`, `PUT /rules/:key`, `GET /settings`, `PUT /settings`                             | read: any user, write: admin |
| Stats              | `GET /stats/overview`, `/stats/timeseries`, `/stats/top-risky-accounts`, `/stats/evaluation`  | analyst, admin               |
| Simulator          | `POST /simulator/start`, `/stop`, `/inject`, `PUT /simulator/config`, `GET /simulator/status` | admin                        |
| Stream             | `GET /stream` (SSE: `transaction`, `alert`)                                                   | analyst, admin               |
| Health             | `GET /health`                                                                                 | public                       |

The browser's `EventSource` cannot send an `Authorization` header, so the client reads the stream with `fetch`.

## Security notes

- Passwords hashed with bcrypt (cost 10). Seed passwords come from env vars, never from the repo.
- helmet, CORS limited to `CLIENT_ORIGIN`, login rate limit (10 attempts per 15 min).
- Role checks happen in server middleware, not only in the UI.
- zod schemas are strict and reject objects where strings are expected, which blocks Mongo operator injection.
- Errors never include stack traces in production.
- Ground-truth labels (`isFraudGroundTruth`, `fraudScenario`) on `POST /transactions` are honoured for admins only, so an analyst cannot rewrite evaluation labels. The account-level `isMule` flag is kept out of API responses.

## Deployment notes

- **Database:** MongoDB Atlas free tier. Put the `mongodb+srv://` string in `MONGODB_URI`, then run `npm run seed` once.
- **Server:** any Node 20 host (Render, Railway). Start command `npm run start`. Set `NODE_ENV=production`, `JWT_SECRET`, `MONGODB_URI`, `CLIENT_ORIGIN` (the deployed client URL), `ADMIN_PASSWORD`, `ANALYST_PASSWORD`. If the host terminates TLS in front of the app, the SSE stream must not be buffered.
- **Client:** `npm run build` produces `client/dist` (Vercel, Netlify or any static host). Set `VITE_API_BASE_URL` to the deployed API origin at build time. Add a rewrite of all paths to `index.html` for React Router.
- This is a demo with synthetic data. Before using anything like it with real data you would need proper secrets management, audit logging and a review of the rules.

## Windows Smart App Control note

If Windows Smart App Control blocks Rollup's native addon (`ERR_DLOPEN_FAILED`), the root `package.json` already overrides `rollup` with `@rollup/wasm-node`. On a machine without that restriction you can delete the `overrides` entry. See [`DECISIONS.md`](DECISIONS.md).

## Project layout

```
server/src  config, models, routes, controllers, middleware, schemas,
            services/{scoring,simulator,evaluation,transactionService,stream}, seed, scripts
server/tests
client/src  api, components, context, pages, tests, utils
docs        evaluation-results.json, benchmark-results.json
DECISIONS.md  choices the brief left open
```

## Screenshots

Not included yet. Run the app (steps above) to see the dashboard, live feed, alert detail with the rule breakdown, and the evaluation page.
