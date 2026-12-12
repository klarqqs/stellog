# Stellog technical architecture

Technical overview of the architecture, telemetry pipelines, Stellar integration, privacy controls, security boundaries, deployment, and the grant roadmap.

![Sample of the operator view. The figures in this picture are not live measurements.](images/overview.jpg)

Stellog is a multi-tenant web and API analytics platform for Stellar projects, forked from Umami 3.5.0. It stores client events and OpenTelemetry aggregates in PostgreSQL on Prisma Postgres (`iad1`). Stellog does not hold a tenant's Stellar secret key, seed phrase, or wallet credential.

- **Production:** [stellog-eta.vercel.app](https://stellog-eta.vercel.app)
- **Source:** [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog)
- **Self-hosting:** `hosting.md`

The sample above is a mock of the operator view: pageviews, visitors, API volume, latency, and an SCF ranking. Those figures are not live measurements.

**Live** means deployed in production. **Funded** means the grant delivers it and it is not in this repository yet. A mixed row says which part is which.

## Contents

1. [System capabilities](#1-system-capabilities)
2. [Architecture overview](#2-architecture-overview)
3. [Stellar integration](#3-stellar-integration)
4. [Web telemetry](#4-web-telemetry)
5. [API analytics](#5-api-analytics)
6. [Tenancy and isolation](#6-tenancy-and-isolation)
7. [Privacy](#7-privacy)
8. [Security controls](#8-security-controls)
9. [Data retention](#9-data-retention)
10. [Deployment](#10-deployment)
11. [Supply chain](#11-supply-chain)
12. [Grant roadmap](#12-grant-roadmap)
13. [Technology stack](#13-technology-stack)
14. [Where to look](#14-where-to-look)

## 1. System capabilities

| Requirement | How | Status |
| --- | --- | --- |
| Multi-tenant isolation and operator view | Umami teams. One operator ranking. | Live |
| Web telemetry | Umami 3.5.0 on PostgreSQL. | Live |
| Script integrity | `public/s/1.js`, SHA-384 pinned. | Live |
| First-party ingestion | `POST /s/e` on the Stellog host. | Live path. Filter-list test funded. |
| Privacy controls | No cookies. IP truncated. Daily salt. | Live |
| OpenTelemetry | JSON live. Bodies dropped. | Live for JSON. Protobuf and gzip load test funded. |
| Route normalization | Addresses and hashes replaced before storage. | Live |
| Operator authentication | Hashed bearer keys. Ranking route only. | Live |
| Open source | MIT. App, tests, and deploy docs in this repo. | Live |
| Anomaly detection | Not built. | Funded, Tranche 1 |

## 2. Architecture overview

A pageview, an OpenTelemetry export, and a reported ledger event land in one PostgreSQL database. Tenant dashboards and the operator ranking read that database. A reported transaction hash links to Stellar Expert.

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

| Subsystem | Role | Status |
| --- | --- | --- |
| Web tracker `public/s/1.js` | Pageviews and referrers. No cookies. | Live |
| Web ingestion `POST /s/e` | Nonce, Origin, bots, and a rate limit. | Live |
| OTel collector `/v1/*` | Counts and latency. Bodies dropped. | Live for JSON |
| Ledger `POST /api/send` | Tenant-reported Stellar events. | Live |
| PostgreSQL | Prisma Postgres in `iad1`. | Live |
| Dashboards | Tenant views and the operator ranking. | Live |
| Anomaly detection | Not built. | Funded, Tranche 1 |

## 3. Stellar integration

Stellar appears in four places: wallet sign-in, reported ledger events, route normalization, and the reference reporter on mainnet.

### 3.1 Wallet sign-in

Sign-in uses a SEP-10 style challenge built with `WebAuth.buildChallengeTx` in `src/lib/starlog-accounts.ts`. The challenge lasts five minutes. An address that is not already linked to an email account is rejected.

| Piece | What it does |
| --- | --- |
| Wallets | Freighter and xBull, through Wallets Kit 2.8.0, in `public/wallet.js`. |
| Linking | The address must already be linked under Settings, then Wallets. |
| Server key | `STELLAR_AUTH_SECRET`. If it is absent in production, wallet sign-in is off. |
| Stored | The public address only. The secret never crosses the wire. |

### 3.2 Reported ledger events

A project reports `wallet_created`, `trustline_added`, `tx_sent`, and `tx_received`. Stellog stores the event name, network (`mainnet` or `testnet`), asset, success flag, and transaction hash. The hash links to Stellar Expert. Stellog does not submit the transaction.

On-chain checks are Funded, Tranche 2. Horizon will check a registered G account, and Soroban RPC will check a registered C contract. Each event is then marked verified or unverified. The same tranche adds a field allowlist so extra strings, such as amount or phone, are not stored.

Automatic capture of Wallets Kit events is not built. If the project does not send the event, the ledger stays empty. The grant adds an opt-in package that reports wallet name, network, and outcome only, and does not send addresses.

### 3.3 Route normalization

`src/stellog/normalize-route.ts` replaces Stellar addresses and hashes before anything is written. Query strings are dropped.

| Path segment | Stored as |
| --- | --- |
| Account `G…` | `{account}` |
| Contract `C…` | `{contract}` |
| Muxed account `M…` | `{muxed}` |
| UUID | `{uuid}` |
| 64-character hex | `{hash}` |
| Numeric id | `{id}` |

### 3.4 Reference reporter on mainnet

Obba, a WhatsApp agent on Stellar mainnet, is the reference reporter. After a confirmed account, trustline, or USDC send, Obba posts the event to `POST /api/send`. Stellog does not submit the transaction. These three mainnet transactions from 19 Nov 2026 are the reference set:

| Event | Transaction |
| --- | --- |
| Wallet created | [e2d5f396a76a…](https://stellar.expert/explorer/public/tx/e2d5f396a76a984bd8a2709a3829b6375c5dbe6665045ac61b615c529a09a68c) |
| USDC trustline | [0f20091cbb7b…](https://stellar.expert/explorer/public/tx/0f20091cbb7bd01c6198952be7485e3e0074bce952187b50b6194bc76ea28f0a) |
| Payment of 2 USDC | [ae635daac269…](https://stellar.expert/explorer/public/tx/ae635daac269925458649bfbd89bfbf7665189353aed237b60e3b0994780505e) |

## 4. Web telemetry

The tenant adds one snippet:

```html
<script defer src="https://stellog-eta.vercel.app/s/1.js"
  data-website-id="YOUR_ID"
  integrity="sha384-…"
  crossorigin="anonymous"></script>
```

1. The browser fetches `/s/1.js`. The SHA-384 integrity check refuses a modified file. The script fetches no further code.
2. The tracker posts the website id, path, and referrer to `POST /s/e`. The session flag is per tab. There is no cookie.
3. The request carries a signed nonce that stays valid for five minutes.
4. A request whose Origin does not match the website returns `403`.
5. A known bot is accepted and stored as nothing.
6. Requests are limited per IP.
7. The IP is truncated before lookup. City and region are not stored. The session salt rotates each UTC day.

For a selected date range, tenants see pageviews, visitors, referrers, session duration, bounce rate, country, and device.

## 5. API analytics

Tenants keep their existing monitoring and add Stellog as a second OpenTelemetry destination. Stellog keeps counts and latency, and drops trace and log bodies on arrival.

| Area | What happens |
| --- | --- |
| Authentication | Team ingest key (`stk_`), stored as a hash. A foreign website id is rejected. |
| Encoding | JSON at `/v1/metrics`, `/v1/traces`, and `/v1/logs`. Protobuf traces were accepted in the 15 Nov 2026 smoke. Gzip has not been exercised. |
| Routes | Normalized with the rules in [section 3.3](#33-route-normalization). |
| Rollups | Counts, errors, and latency, in hour and day tables. |
| Bodies | Trace spans and log messages are dropped. |

The operator ranking already reads those rollups. Funded for Tranche 2: an API dashboard of routes, status codes, and p50/p95 for a selected range, plus JSON, Protobuf, and gzip in a 24-hour load test. The report will be `docs/load-test.md`.

## 6. Tenancy and isolation

A project is an Umami team. A website or an API property is an Umami website on that team. Queries for a tenant are scoped to the teams that user belongs to.

Row-level security is off. `rls-decision.md` records why: the app uses one pooled database role, and a session variable on that pool would leak across requests. Isolation today is the application query plus the ingest-key check.

Migration 31 creates a `stellog_operator` role as `NOLOGIN` with `SELECT` on the API rollup tables. The application does not connect as that role yet. Database-level isolation and a two-tenant suite in CI are Funded, Tranche 2.

| Who | How they get in | What they can see |
| --- | --- | --- |
| Tenant | Email session, or a linked wallet | Their own projects |
| SCF operator | Operator role | Every project that is not deleted, as a ranking |
| Operator key | Bearer token, stored as a hash | The ranking route only. Tenant APIs return `401`. |
| Ingest key (`stk_`) | Hashed token, bound to one team | Nothing. It only sends API metrics. |

## 7. Privacy

Stellog counts traffic, not people. The tracker sets no cookie and writes nothing to the visitor's device.

| Data | What is kept |
| --- | --- |
| IP | Truncated before lookup. City and region are not stored. |
| Session | The salt rotates each UTC day. |
| API data | Counts, errors, and latency. Bodies are dropped. Addresses are stripped from routes. |
| Wallets | The public address only. |
| Ledger extras | Extra strings can still be stored. The allowlist is Funded, Tranche 2. |
| Erasure | A tenant-triggered erase is Funded, Tranche 3. |

Data residency today is Prisma Postgres in `iad1` (US East, North Virginia), with the Vercel functions in the same region. There is no replica. In Tranche 3 the collector, the dashboard, and the database move to the Linux VPS in `hosting.md`.

## 8. Security controls

| Threat | What the code does |
| --- | --- |
| Forged pageviews | Origin check, bot filter, rate limit, and a daily session salt. |
| Cross-tenant ingest | Ingest keys are hashed and bound to one team. A foreign website id is rejected. |
| Stolen operator key | The key is a hash. Revoking it makes the ranking route return `401`. |
| Cross-tenant reads | Tenant APIs require a session on that team. Row-level security is off. |
| Stellar secret keys | Stellog never receives one. Wallet sign-in stores the public address only. |
| Forged ledger events | Not addressed yet. Hashes are self-reported until the Tranche 2 checks ship. |

| Surface | What a request must pass |
| --- | --- |
| `POST /s/e` | A signed nonce valid for five minutes, a matching Origin, and a per-IP rate limit. |
| Wallet sign-in | A five-minute challenge, from an address already linked to an email account. |
| `/v1/*` | A team ingest key. A payload for another tenant's website is rejected. |
| Operator key | A hashed bearer token, limited to the ranking route, and revocable. |
| Operator reads | An application check today. Database isolation is Funded, Tranche 2. |

The written threat model is Funded, Tranche 2.

## 9. Data retention

Stellog keeps web events, API rollups, ledger events, and account records in one PostgreSQL database. It does not keep payload bodies.

| Data | One row per | Kept |
| --- | --- | --- |
| Teams and websites | A project, and each site on it | Until deleted |
| Web events and sessions | A pageview, and a per-tab session | Until a prune runs |
| API rollups | A route, status, and period | Until a prune runs |
| Ledger events | A reported event | Until deleted |
| Accounts and wallet links | A user, and each linked address | Until the user is deleted |
| Ingest and operator keys | A key, stored as a hash | Until revoked |

The prune timer in `infra/systemd/` is in the tree and is not installed by the Vercel deploy, so retention is not enforced on the shared service today.

## 10. Deployment

The shared service is a Next.js app on Vercel, with functions in `iad1`. PostgreSQL is Prisma Postgres, store `stellog-db`, in the same region. Application queries use the pooled host. Migrations use the direct host. Both require TLS.

| Check | Behavior |
| --- | --- |
| `GET /api/heartbeat` | Returns `{ "ok": true }` when the process is up. It does not check Postgres. |
| `GET /api/health` | Runs `SELECT 1` and returns `503` when the database does not answer. |
| Backups | `runbooks.md` covers `scripts/backup-db.sh` and restore. |
| Prune timer | In `infra/systemd/`. Not installed by the Vercel deploy. |

Funded, Tranche 1: an external uptime probe and a public status page. Funded, Tranche 2: alerts, a restore drill, and an incident runbook.

## 11. Supply chain

`public/s/1.js` is built from this repository. The snippet carries the SHA-384 from `src/stellog/tracker-pin.json` and `crossorigin="anonymous"`. The script fetches no further code.

```sh
openssl dgst -sha384 -binary public/s/1.js | openssl base64 -A
```

`pnpm-lock.yaml` locks the install. Signed release images and an SBOM are Funded, Tranche 3.

## 12. Grant roadmap

| Area | Today | With the grant |
| --- | --- | --- |
| Anomaly detection | Not built | Checks against each project's own history. Tranche 1. |
| Uptime | Heartbeat and health only | External probe and a public status page. Tranche 1. |
| Operator sign-in | Role and revocable keys | TOTP for every operator account. Tranche 1. |
| OpenTelemetry | JSON live. Protobuf accepted. Gzip not exercised. | JSON, Protobuf, and gzip, with a 24-hour load test. Tranche 2. |
| API dashboard | Rollups stored. The ranking reads them. | Routes, status codes, and p50/p95. Tranche 2. |
| Ledger events | Self-reported hashes. Extra fields are stored. | Horizon and RPC checks, plus a field allowlist. Tranche 2. |
| Web ingest | Nonce, Origin, bots, and a rate limit | A proxy that rejects Stellar keys, 64-character hashes, and identify calls. Tranche 2. |
| Isolation | Application query and ingest-key checks | Database isolation and a two-tenant suite in CI. Tranche 2. |
| Operations | Manual runbooks | Alerts, a restore drill, and an incident runbook. Tranche 2. |
| Hosting | Vercel and Prisma Postgres in `iad1` | Self-hosted VPS, daily backup, and a handover checklist. Tranche 3. |
| Privacy | No tenant erasure route | Tenant-triggered erasure and a compliance note. Tranche 3. |
| Releases | Lockfile and a pinned tracker | Signed images and an SBOM. Tranche 3. |

## 13. Technology stack

All of the code is MIT licensed.

| Piece | Job |
| --- | --- |
| OpenTelemetry | API metrics. JSON is live. |
| Umami 3.5.0 | Web analytics. The tracker is `public/s/1.js`. |
| PostgreSQL | One database for web events, API rollups, and ledger events. |
| Prisma | Schema and queries. Production is Prisma Postgres in `iad1`. |
| Stellar | Wallet sign-in. Freighter and xBull. The public address is what is stored. |
| Next.js | Portal and collector, on Vercel. |
| Caddy | TLS and routing for the self-hosted path in `hosting.md`. |
| Docker | `docker compose up` builds this repository's `Dockerfile`. |

## 14. Where to look

| What | Where |
| --- | --- |
| Live product | [stellog-eta.vercel.app](https://stellog-eta.vercel.app) |
| Source | [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog) |
| Hosting | `hosting.md` |
| Backups and restore | `runbooks.md` |
| Isolation decision | `rls-decision.md` |
| Grant proposal | [Stellog proposal](https://docs.google.com/document/d/1Aniv4qKB4KW4To-G2c2FzTXrpvJBUcVZVRLfU0sFpok/edit?usp=sharing) |
| Tracker pin | `src/stellog/tracker-pin.json` |
| Route normalizer | `src/stellog/normalize-route.ts` |
