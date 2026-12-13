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
