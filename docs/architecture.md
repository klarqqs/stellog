# Stellog technical architecture

Stellog is a multi-tenant web and API analytics service for Stellar projects. It is a fork of Umami 3.5.0. PostgreSQL is the store. Stellog does not hold funds and does not hold a tenant's Stellar secret key.

The public demo runs at [stellog-eta.vercel.app](https://stellog-eta.vercel.app). Self-hosting steps are in [hosting.md](hosting.md).

![Sample of the operator view. The figures in this picture are not live measurements.](images/overview.jpg)

The picture above is a sample of the operator view: one board for pageviews, visitors, API requests, and latency, then a ranking of projects. The figures in that picture are not live measurements.

Live means running today. Funded means the grant delivers it, and it is not in this repository yet.

## Summary

| Requirement | How Stellog meets it | Status |
| --- | --- | --- |
| Multi-tenant, with one operator view | A project is an Umami team. A tenant sees only their projects. An SCF operator ranks every project. | Live |
| Web analytics on Umami | Fork of Umami 3.5.0 on PostgreSQL. | Live |
| Version-pinned tracker | `public/s/1.js`, sha384 pinned in `src/stellog/tracker-pin.json`. Locked dependencies. The script fetches no further code. | Live |
| Same-host collection path | The tracker and the collector are `/s/1.js` and `POST /s/e` on the Stellog host. A filter-list test is not in this repository. | Live path, no filter-list test |
| GDPR without a consent banner | No cookies. The IP is truncated before lookup. City and region are not stored on the collect path. The session salt rotates each UTC day. | Live |
| API analytics from OpenTelemetry | JSON OTLP is live. Protobuf traces were accepted in the 15 Nov 2026 smoke. Gzip has not been exercised. Log and trace bodies are not stored. | Live for JSON. Funded for every encoding and a load test. |
| Stellar-aware route names | G, C, and M addresses, UUIDs, hashes, and numeric ids are replaced before storage. | Live |
| Operator API keys | Bearer keys, stored as hashes, revocable, limited to the ranking route. | Live |
| Open source, one repository | MIT licensed. The app, tests, and deployment docs are in this repository. | Live |
| Anomaly detection | Not in this repository. | Funded |

## System overview

A pageview, an OpenTelemetry export, and a reported ledger event all land in one PostgreSQL database. Tenant dashboards and the operator ranking read that database. A reported transaction hash links out to Stellar Expert.

```mermaid
flowchart LR
  site["Tenant site"] --> script["Tracker /s/1.js"]
  script --> web["POST /s/e"]
  api["Tenant API"] --> otel["OTLP /v1"]
  app["Stellar app"] --> send["POST /api/send"]
  web --> pg[("Prisma Postgres, iad1")]
  otel --> pg
  send --> pg
  pg --> tenant["Tenant dashboard"]
  pg --> operator["Operator ranking"]
  send --> expert["Stellar Expert"]
```

| Component | Role | Status |
| --- | --- | --- |
| Tracker `public/s/1.js` | Pageviews, referrers, and a per-tab session. No cookies. sha384 is pinned in `src/stellog/tracker-pin.json`. | Live |
| Web collector `POST /s/e` | Signed nonce, Origin check, bot rejection, and a per-IP rate limit. A wrong Origin returns 403. A known bot is accepted and stored as nothing. | Live |
| OTel collector `/v1/metrics`, `/v1/traces`, `/v1/logs` | Counters and latency histograms are kept. Log and trace bodies are dropped. | Live for JSON |
| Ledger events `POST /api/send` | Named Stellar events reported by the tenant's app. | Live |
| PostgreSQL | Web events and API rollups in one database. | Live. Prisma Postgres in `iad1`. |
| Dashboards | A tenant sees only their projects. An SCF operator ranks every project. | Live |
| Anomaly detection | Rule-based checks against each project's own history. | Funded, Tranche 1 |

## Stellar integration

Stellar appears in four places: wallet sign-in, reported ledger events, route normalization, and the reference reporter on mainnet.

### 1. Wallet sign-in

Sign-in uses a SEP-10 style challenge on the public network, built with `WebAuth.buildChallengeTx` in `src/lib/starlog-accounts.ts`. The challenge lasts five minutes. An address that is not already linked to an email account is rejected, so a wallet alone cannot create an account.

| Step | What happens |
| --- | --- |
| Wallets | Freighter and xBull, through Stellar Wallets Kit 2.8.0, bundled in `public/wallet.js` with those two modules only. `GET /api/auth/wallet/config` lists them. |
| Linking first | The signed address must already be linked to an email account under Settings, then Wallets. An unknown address is rejected. Wallet-only signup is not built. |
| Server key | `STELLAR_AUTH_SECRET`. When it is absent in production, wallet sign-in is off. |
| What is stored | The public address only. Stellog verifies a signature and never receives a secret. |

### 2. Reported ledger events

The ledger is a set of named events reported by the tenant's app, not a chain watcher. A project reports `wallet_created`, `trustline_added`, `tx_sent`, and `tx_received`. Stellog stores the event name, the network (`mainnet` or `testnet`), the asset, a success flag, and the transaction hash. The hash links to Stellar Expert. Stellog does not submit the transaction and does not watch Horizon.

Two limits matter:

- Hashes are self-reported. Nothing checks them against the chain today. The grant adds a Horizon check for a project's registered G account and a Stellar RPC check for a registered C contract. Each event is then marked verified or unverified. That work is Funded, Tranche 2.
- Extra fields are stored. If a reporter also sends `amount` or `phone`, those strings are stored on the event. The grant adds a field allowlist so only the fields above are kept. That work is Funded with the verification work.

Automatic capture of Wallets Kit events is not built. If the project does not send the event, the ledger stays empty. The grant adds an opt-in package that reports wallet name, network, and outcome only, and does not send addresses.

### 3. Route normalization

Stellar APIs put addresses and hashes in URLs. Stored as-is, every account would become its own route and its address would be kept. Stellog replaces each such segment before anything is written, in `src/stellog/normalize-route.ts`. Query strings are dropped. The 15 Nov 2026 smoke stored `/accounts/{account}` and `/tx/{hash}` from raw inputs.

| Path segment | Stored as |
| --- | --- |
| Account `G…` | `{account}` |
| Contract `C…` | `{contract}` |
| Muxed account `M…` | `{muxed}` |
| UUID | `{uuid}` |
| Hex hash | `{hash}` |
| Numeric id | `{id}` |

### 4. Reference reporter on mainnet

Obba, a WhatsApp agent on Stellar mainnet, is the reference reporter. After a confirmed USDC send, trustline, or new account, Obba posts the event to `POST /api/send` for its website. Stellog does not submit the transaction. These three mainnet transactions from 19 Nov 2026 are the reference set:

- Wallet created: [e2d5f396a76a984bd8a2709a3829b6375c5dbe6665045ac61b615c529a09a68c](https://stellar.expert/explorer/public/tx/e2d5f396a76a984bd8a2709a3829b6375c5dbe6665045ac61b615c529a09a68c)
- USDC trustline: [0f20091cbb7bd01c6198952be7485e3e0074bce952187b50b6194bc76ea28f0a](https://stellar.expert/explorer/public/tx/0f20091cbb7bd01c6198952be7485e3e0074bce952187b50b6194bc76ea28f0a)
- Payment of 2 USDC: [ae635daac269925458649bfbd89bfbf7665189353aed237b60e3b0994780505e](https://stellar.expert/explorer/public/tx/ae635daac269925458649bfbd89bfbf7665189353aed237b60e3b0994780505e)

## Web analytics

A pageview is one request from the visitor's browser to Stellog. The tenant adds one snippet:

```html
<script defer src="https://stellog-eta.vercel.app/s/1.js"
  data-website-id="YOUR_ID"
  integrity="sha384-…"
  crossorigin="anonymous"></script>
```

1. The browser fetches `/s/1.js`. The integrity hash makes it refuse a modified file. The script fetches no further code.
2. The tracker posts the website id, path, and referrer to `POST /s/e`, with a per-tab session flag and no cookie.
3. The request carries a signed nonce that stays valid for five minutes.
4. A request whose Origin does not match the website returns 403.
5. A known bot is accepted and stored as nothing, so it cannot tell it was filtered.
6. Requests are limited per IP.
7. The IP is truncated before lookup. City and region are not stored. The session salt rotates each UTC day. The event is written to PostgreSQL.

Tenants see pageviews, visitors, referrers, session duration, bounce rate, country, and device for a selected date range.

## API analytics

Tenants keep their existing monitoring and add Stellog as a second OpenTelemetry destination. Stellog keeps counts and latency histograms, and drops everything else on arrival.

1. The request carries a team ingest key (`stk_`), stored only as a hash. A payload that names another tenant's website is rejected.
2. JSON OTLP is accepted at `/v1/metrics`, `/v1/traces`, and `/v1/logs`. Protobuf traces were accepted in the 15 Nov 2026 smoke. Gzip has not been exercised.
3. The route is normalized with the rules above.
4. Request counts, error counts, and latency histograms are written, then rolled into hour and day tables.
5. Trace and log bodies are not kept.

The operator ranking already reads those rollups. A dedicated API dashboard of normalized routes, status codes, and p50 and p95 for a selected range is Funded, Tranche 2. JSON, protobuf, and gzip, with a 24-hour load test, are Funded in the same tranche. The report will be `docs/load-test.md`.

## Tenancy and isolation

A project is an Umami team. A website or an API property is an Umami website on that team. Queries for a tenant are scoped to the teams and websites that user belongs to. Row-level security is not enabled. [rls-decision.md](rls-decision.md) records why: the app uses one pooled database role, and a session variable on that pool would leak across requests. Isolation today is the application query plus the ingest-key check. Two-tenant tests cover a foreign website id and a foreign ingest key. A database superuser can still read every row.

Migration 31 creates a `stellog_operator` Postgres role as `NOLOGIN` with `SELECT` on the API rollup tables. The application does not connect as that role yet. The grant moves isolation into the database, with a two-tenant suite in CI. That work is Funded, Tranche 2.

| Who | How they get in | What they can see |
| --- | --- | --- |
| Tenant | Email session, or a linked wallet | Only their own projects |
| SCF operator | Operator role | Every project that is not deleted, as a ranking |
| Operator key | Bearer token, stored as a hash, revocable | The ranking route only. Tenant website APIs return 401. |
| Ingest key (`stk_`) | Stored as a hash, bound to one team | Nothing. It only sends API metrics. |

## Privacy

Stellog counts traffic, not people. The tracker sets no cookie and writes nothing to the visitor's device.

| Data | What is kept |
| --- | --- |
| IP | Truncated before lookup. City and region are not stored on the collect path. |
| Session | The salt rotates each UTC day, so visits do not link across days. |
| API data | Counts, errors, and latency only. Trace and log bodies are not kept. Stellar addresses and hashes are stripped from routes. |
| Wallets | A linked wallet stores the public address only. |
| Ledger extras | A reporter can still attach extra strings, such as `amount` or `phone`. The allowlist that drops them is Funded. |
| Erasure | A tenant-triggered erase of a project and a distinct id is Funded, Tranche 3. |

Data residency today is Prisma Postgres, region `iad1` (US East, North Virginia, United States). The Vercel functions that query it run in the same region. There is no replica. In Tranche 3 the collector, the dashboard, and the database move to the Linux VPS in [hosting.md](hosting.md), with PostgreSQL on that machine and the daily backup script. The provider and city are chosen at that move and published.

## Supply chain

`public/s/1.js` is built from this repository. The snippet carries the sha384 from `src/stellog/tracker-pin.json` and `crossorigin="anonymous"`. The script fetches no further code. A tenant can recompute the hash:

```sh
openssl dgst -sha384 -binary public/s/1.js | openssl base64 -A
```

`pnpm-lock.yaml` locks the install. This is not a third-party reproducible-build audit. Signed release images and SBOMs are Funded, Tranche 3.

## Limits

| Surface | What a request must pass |
| --- | --- |
| Web collection `POST /s/e` | A signed nonce valid for five minutes. An Origin that matches the website, or 403. A per-IP rate limit. A known bot is accepted and stored as nothing. |
| Wallet sign-in | A challenge valid for five minutes. A signature from an address already linked to an email account. |
| API ingest `/v1/*` | A team ingest key stored as a hash and bound to one team. A payload that names another tenant's website is rejected. |
| Operator key | A bearer token stored as a hash, limited to the ranking route, and revocable. Revoking it returns 401. |
| Operator reads | An application-level check today. Database-level isolation is Funded, Tranche 2. |

## Data kept

Stellog keeps web events, API rollups, ledger events, and account records in one PostgreSQL database. It does not keep payload bodies.

| Data | One row per | Kept |
| --- | --- | --- |
| Teams and websites | A project, and each website or API property on it | Until deleted |
| Web events and sessions | A pageview, and a per-tab session | Until a prune runs. The timer is not installed on the Vercel deploy. |
| API rollups | A project, route, status, and period, in hour and day tables | Until a prune runs. The timer is not installed on the Vercel deploy. |
| Ledger events | Name, network, asset, success flag, transaction hash, and any extra data sent | Until deleted |
| Accounts and wallet links | A user, and each linked public address | Until the user is deleted |
| Ingest keys and operator keys | A key, stored as a hash | Until revoked |

The prune timer in `infra/systemd/` is in the tree and is not installed by the Vercel deploy, so retention is not enforced on the shared service today.

## Deployment

The shared service is a Next.js app on Vercel, with functions in `iad1`. PostgreSQL is Prisma Postgres, store `stellog-db`, in the same region. Application queries use the pooled host. Migrations and direct access use the direct host. Both require TLS.

| Check | Behavior |
| --- | --- |
| `GET /api/heartbeat` | Returns `{ "ok": true }` when the process is up. It does not check Postgres. |
| `GET /api/health` | Runs `SELECT 1` and returns 503 when the database does not answer. |
| Backups | [runbooks.md](runbooks.md) covers `scripts/backup-db.sh`, restore, and the ops check. |
| Prune timer | In `infra/systemd/`. Not installed by the Vercel deploy. |
| Tests | CI runs unit tests, Postgres integration tests, and Playwright. |

An external uptime probe and a public status page are Funded, Tranche 1. Alerts, a restore drill, and an incident runbook are Funded, Tranche 2.

## Threats this repository already addresses

| Threat | What the code does |
| --- | --- |
| Forged pageviews | Origin check, bot rejection, rate limit, and a daily session salt. |
| Metric inflation or cross-tenant ingest | Ingest keys are hashed and bound to one team. A foreign website id is rejected. |
| Stolen operator key | The key is a hash. Revoking it makes the ranking route return 401. |
| Cross-tenant reads | Tenant APIs require a session on that team. Row-level security is off, so a database superuser can read every row. |
| Secret keys on Stellar | Stellog never receives a tenant secret. Wallet sign-in stores the public address only. |
| Forged ledger events | Not addressed yet. Hashes are self-reported until the Horizon check ships. |

The written threat model, covering forged ingest, metric inflation, stolen ingest keys, cross-tenant reads, and forged ledger events, is Funded, Tranche 2.

## What the grant adds

| Area | Today | With the grant |
| --- | --- | --- |
| Anomaly detection | Not built | Rule-based checks against each project's own history, with a published false-positive count. Tranche 1. |
| Uptime | Heartbeat and health only | External probe, public status page, 30 days of data. Tranche 1. |
| Operator sign-in | Operator role and revocable keys | Mandatory TOTP for every operator account. Tranche 1. |
| OpenTelemetry | JSON live. Protobuf accepted. Gzip not exercised. | JSON, protobuf, and gzip, with a 24-hour load test. Tranche 2. |
| API dashboard | Rollups are stored and the ranking reads them | Normalized routes, status codes, and p50 and p95 for a selected range. Tranche 2. |
| Ledger events | Self-reported hashes. Extra fields are stored. | Horizon and RPC checks, verified and unverified marks, and a field allowlist. Tranche 2. |
| Web ingest | Nonce, Origin, bots, and rate limit | A proxy that rejects Stellar keys, 64-character hex hashes, and identify calls. Tranche 2. |
| Isolation | Application query and ingest-key checks | Database-level isolation and a two-tenant suite in CI. Tranche 2. |
| Operations | Manual runbooks | Alerts, a restore drill, and an incident runbook. Tranche 2. |
| Hosting | Vercel and Prisma Postgres in `iad1`. No replica. | Self-hosted VPS, daily backup, and a handover checklist. Tranche 3. |
| Privacy | No tenant erasure route | Tenant-triggered erasure and a compliance document. Tranche 3. |
| Releases | Lockfile and a pinned tracker | Signed images and an SBOM on each release. Tranche 3. |
| After launch | Founder-run | 12 months of operation, then handover to a community operator. Tranche 3. |

## Technology

All of the code is MIT licensed.

| Piece | Job |
| --- | --- |
| OpenTelemetry | API metrics. JSON is live. Protobuf traces were accepted in the 15 Nov 2026 smoke. Gzip has not been exercised. |
| Umami 3.5.0 | Web analytics. MIT, forked. The tracker is `public/s/1.js`, pinned with sha384. |
| PostgreSQL | Storage. One database for web events, API rollups, and ledger events. |
| Prisma | Schema and queries. Production is Prisma Postgres in `iad1`. |
| Stellar | Project identity. Freighter and xBull sign a SEP-10 challenge. The public address is what is stored. |
| Next.js | Portal and collector. The shared service runs on Vercel. |
| Caddy | TLS and routing on the self-hosted path in [hosting.md](hosting.md). |
| Docker | One-command deploy. `docker compose up` builds this repository's `Dockerfile`. |

## Where to look

| What | Where |
| --- | --- |
| Live product | [stellog-eta.vercel.app](https://stellog-eta.vercel.app) |
| Source | [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog) |
| Hosting | [hosting.md](hosting.md) |
| Backups and restore | [runbooks.md](runbooks.md) |
| Isolation decision | [rls-decision.md](rls-decision.md) |
| Tracker pin | `src/stellog/tracker-pin.json` |
| Route normalizer | `src/stellog/normalize-route.ts` |
| Project websites | A project's site list is the websites on that team. |
| Secret scan | `.gitleaks.toml` lists the docs sample token and the test compose key. They are placeholders. |
