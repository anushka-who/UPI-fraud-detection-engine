# Decisions

Short log of choices where the brief left room. Format: decision, reason.

- **Plain modern JS (ES modules), no TypeScript.** The brief allows it; fastest path to a working, consistent codebase under a deadline.
- **npm workspaces** (root, `server`, `client`). One `npm install`, one `npm run dev`.
- **Amounts are stored as rupees (Number, max 2 decimals).** Brief default; thresholds in rules are in rupees.
- **MongoDB runs in Docker (`docker-compose.yml`).** Local Community Server MSI was blocked by Windows Smart App Control (its installer helper DLL is unsigned), and I did not want to disable that protection. Atlas also works: just change `MONGODB_URI`.
- **`bcryptjs` instead of `bcrypt`.** Same algorithm and cost factor, but pure JS: no native build step, and native `.node` addons are at risk of being blocked by Smart App Control on this machine.
- **Server tests use a real MongoDB** (a separate `upi_fraud_test` database) instead of an in-memory server, to avoid an extra dependency that downloads binaries. Rule unit tests use an injected fake context and need no DB.
- **Rollup is overridden with `@rollup/wasm-node`** (root `package.json` `overrides`). Windows Smart App Control blocks Rollup's native `.node` addon, which Vite and Vitest load. The WASM build is a drop-in replacement (a bit slower, same output). On a machine without that restriction you can delete the override.
- **Tailwind CSS v3 (PostCSS), not v4.** v4 ships a native Rust addon that would hit the same Smart App Control block.
- **`crypto.randomUUID()` for `txnId`** rather than adding the `uuid` package.
- **Portable `mongod` for development on this machine.** Docker Desktop would not start (stale socket files in `%LOCALAPPDATA%\Docker\run`), so I extracted the official MSI with `msiexec /a` (no installer custom actions) and ran `mongod` as a normal user process on `127.0.0.1:27017`. Docker Compose remains the documented route.
- **`Account.accountType` (`personal` | `merchant`) added.** The brief's `fan_in_mule` rule would otherwise fire on every busy shop. Merchants are exempt from fan-in; mules are personal accounts.
- **Alert stores denormalised `payerUpi`, `payeeUpi`, `amount`, `txnStatus`.** The queue list renders without joining to transactions.
- **`high_amount` has two extra params:** `relativeMinAmount` (₹2,000) and `minHistory` (5). Without them a ₹300 payment from someone who normally pays ₹40 is "7x the average" and fires. The ₹50,000 absolute limit still applies regardless.
- **Baselines (rolling average, txn count, known devices) update only for approved txns.** A blocked fraud must not teach the engine that large transfers are normal.
- **"Known payee" means a prior non-blocked payment.**
- **Scoring runs before insert, so rules count the scored txn as +1** ("more than N" means the Nth+1 including this one).
- **Unknown `/api/*` routes return 401, not 404,** because authentication middleware runs before route matching. Avoids leaking which routes exist to unauthenticated callers.
- **Simulator submits through a serial queue.** Later transactions must see earlier ones (fan-in, velocity), as they would in real traffic spaced seconds apart.
- **Ground-truth fields on `POST /transactions` are honoured only for admins.** Otherwise an analyst could rewrite evaluation labels. `timestamp` is accepted (not in the future, at most 7 days old) so scenarios and the evaluation script can replay history.
- **Normal traffic is paced per account (max 4 payments per 30 min) and accounts under attack are locked out of normal traffic for 60 min.** First evaluation run showed a ~70% false-positive rate: unpaced "normal" payers tripped `velocity_payer` and `fan_out` thousands of times. That is a simulator realism bug, not a rule problem; a regression test now guards it. Side effect: the ~200-account population caps ordinary traffic at about 0.35 txn/s, so the default simulator speed is 0.3 txn/s.
- **Evaluation is deterministic and runs on a virtual clock** (`npm run evaluate`): seeded RNG, explicit timestamps, no real-time waits. 20,000 txns take about two minutes.
- **Default rule weights are the brief's, not tuned to the simulator.** Weights fitted to labels produced by the same simulator would inflate the numbers without making the engine better. The weakest scenario (`rapid_burst`) is limited by the rule's own threshold (more than 5 txns in 10 min), so its first five payments cannot fire it; that is reported as-is.
- **Optional "dry run on last 24h" on the Rules page was not built** (the brief says "if time permits").
- **Code-splitting skipped.** The client bundle is about 717 kB (211 kB gzipped); fine for an internal analyst tool.
