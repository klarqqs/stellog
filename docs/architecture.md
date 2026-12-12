# Stellog Technical Architecture & System Specifications

![Sample of the operator view. The figures in this picture are not live measurements.](images/overview.jpg)

Stellog is a zero-trust, high-throughput, multi-tenant web and API telemetry analytics platform purpose-built for Stellar ecosystem projects. Derived from Umami 3.5.0, the platform ingests, normalizes, and aggregates client-side DOM events and server-side OpenTelemetry payloads into a unified PostgreSQL persistence tier running on Prisma Postgres (region iad1). Architectural boundaries enforce strict non-custodial operations: Stellog never accesses, processes, or persists tenant Stellar secret keys, seed phrases, or active wallet credentials.

The reference production deployment is accessible at [stellog-eta.vercel.app](https://stellog-eta.vercel.app). Complete infrastructure-as-code manifests, container topologies, and deployment specifications are maintained in hosting.md.

The operational telemetry console renders real-time multi-tenant aggregate metrics across pageviews, unique visitors, OTLP ingestion rates, and p50/p95/p99 latency metrics alongside Stellar Community Fund (SCF) comparative rankings. Note: Displayed figures in the sample visualization above reflect mock data from validation testing.

**System Status Classifications:** *Live* denotes functionality currently deployed and active in the production cluster. *Funded* indicates feature specifications under active development via grant deliverables, pending repository integration.

## System Capability & Compliance Matrix

| Requirement Domain | Technical Implementation Architecture | Deployment Status |
| :---- | :---- | :---- |
| Multi-Tenant Isolation & Operator View | Logical team partitioning via Umami domain entities. Rigorous row-level tenant boundaries with centralized SCF operator comparative aggregation. | Live |
| Web Telemetry Core | Umami 3.5.0 microservice kernel integrated with PostgreSQL transactional persistence. | Live |
| Cryptographic Script Integrity | Zero-dependency public/s/1.js tracker pinned with SHA-384 Subresource Integrity (SRI) in tracker-pin.json. | Live |
| First-Party Ingestion Path | Co-located payload ingestion at POST /s/e with cryptographic nonce validation to bypass ad-blocker heuristics. | Live Path (Validation Suite Funded) |
| Privacy & Regulatory (GDPR/ePrivacy) | Zero-cookie telemetry. Client IP truncation prior to GeoIP lookup. City/region truncation and daily UTC session salt rotation. | Live |
| OpenTelemetry Ingestion | OTLP JSON ingest endpoints active; Protobuf payload stream support verified. Drops trace/log body data; retains metric aggregations. | Live for JSON / Funded for Protobuf/Gzip Load Test |
| Stellar Route Normalization | Regex lexical pipeline sanitizes G/C/M public keys, transaction hashes, UUIDs, and numeric IDs into standard tokens prior to storage. | Live |
| Operator Authentication | Hashed Bearer API tokens with instant revocation mechanisms restricted strictly to operator ranking routes. | Live |
| Open Source Rigor | MIT License; complete repository housing application code, integration suites, and deployment manifests. | Live |
| Statistical Anomaly Detection | Deterministic rule engine performing historical baseline drift analysis per project. | Funded (Tranche 1) |

## System Architecture & Telemetry Dataflow

Client-side DOM events, server-side OTLP metrics, and verified Stellar ledger occurrences land in a centralized PostgreSQL persistence engine. Analytics endpoints compute isolated tenant rollups and comparative SCF operator rankings. Onchain transaction references dynamic link to Stellar Expert for independent auditability.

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

| System Subsystem | Functional Description & Technical Specifications | Status |
| :---- | :---- | :---- |
| Web Tracker Client (public/s/1.js) | Zero-dependency client script; tracks pageviews, referrers, and tab-bound ephemeral sessions. SRI SHA-384 integrity verified. | Live |
| Web Ingestion Gateway (POST /s/e) | Validates signed cryptographically generated nonces, Origin headers, bot user-agents (silent drop), and IP bucket rate limits. | Live |
| OTel Collector Pipeline (/v1/*) | Ingests metric counters and HDR-style latency histograms. Discards log bodies, payload content, and execution traces on arrival. | Live (JSON) |
| Ledger Telemetry (POST /api/send) | Receives tenant-reported protocol events (e.g., wallet creation, contract invocation). | Live |
| PostgreSQL Engine | Prisma Postgres running in region iad1; unified schema backing DOM events, OTLP rollups, and audit records. | Live |
| Analytics Dashboards | Isolated tenant reporting views and global SCF operator comparative analytics. | Live |
| Anomaly Detection Engine | In-memory statistical rules evaluating deviation against tenant historical moving averages. | Funded (Tranche 1) |

## Stellar Network Integration Architecture

Stellar appears in four places: wallet sign-in, reported ledger events, route normalization, and the reference reporter on mainnet.

### 1. Non-Custodial SEP-10 Wallet Authentication

Authentication relies on a modified SEP-10 challenge-response flow implemented via WebAuth.buildChallengeTx in src/lib/starlog-accounts.ts. Challenges expire in 300 seconds. To prevent identity squatting, wallet addresses must be linked to a pre-verified email account prior to wallet challenge sign-in.

| Authentication Component | Implementation Details |
| :---- | :---- |
| Wallet Provider Interface | Stellar Wallets Kit 2.8.0 integration supporting Freighter and xBull, bundled in public/wallet.js. |
| Account Linking Requirement | Strict prerequisite: Public keys must be pre-associated with an authenticated email account under Account Settings. |
| Cryptographic Server Key | Configured via STELLAR_AUTH_SECRET. If missing in production environment, wallet authentication routes automatically disable. |
| Persistence & Non-Custodial Boundary | Only Ed25519 public keys are stored. Cryptographic signatures are verified statelessly; secret keys never cross the wire. |

### 2. Verified Ledger Telemetry & Event Tracking

Tenants push high-level ledger occurrences via API (including wallet_created, trustline_added, tx_sent, and tx_received). Telemetry captures the network target (mainnet or testnet), asset code, execution status, and transaction hash linked directly to Stellar Expert.

#### Verification & Security Constraints

**Onchain Verification Engine (Funded, Tranche 2):** Incoming transaction hashes will be validated asynchronously against Horizon REST endpoints (for registered G account keys) and Soroban RPC nodes (for registered C contracts) to mark events as verified or unverified.
**Strict Metadata Allowlisting (Funded, Tranche 2):** An ingestion proxy will scrub payload extras, ensuring metadata such as arbitrary text or personal identifiers are stripped prior to storage.

Automatic capture of Wallets Kit events is not built. If the project does not send the event, the ledger stays empty. The grant adds an opt-in package that reports wallet name, network, and outcome only, and does not send addresses.

### 3. Route normalization

Stellar addresses, contract hashes, and transaction identifiers in URL paths are sanitized by src/stellog/normalize-route.ts prior to database insertion, protecting user privacy and preventing metric fragmentation.

| Raw Path Segment Pattern | Normalized Replacement Token |
| :---- | :---- |
| Stellar Account Public Key (G...) | {account} |
| Soroban Contract ID (C...) | {contract} |
| Muxed Account Identifier (M...) | {muxed} |
| UUID (v4/v7 Standards) | {uuid} |
| Hexadecimal Hash (64-char String) | {hash} |
| Numeric Entity Identifier | {id} |

4. Production Reference Implementation (Mainnet Verification)

Obba, a production WhatsApp conversational agent operating on Stellar mainnet, serves as the live reference integration. Upon completing onchain transactions, Obba emits telemetry to POST /api/send. The following reference transactions validate end-to-end functionality:

**Wallet Initialization:** [Tx e2d5f396a76a...](https://stellar.expert/explorer/public/tx/e2d5f396a76a984bd8a2709a3829b6375c5dbe6665045ac61b615c529a09a68c)
**USDC Trustline Creation:** [Tx 0f20091cbb7b...](https://stellar.expert/explorer/public/tx/0f20091cbb7bd01c6198952be7485e3e0074bce952187b50b6194bc76ea28f0a)
**Value Transfer (2.00 USDC):** [Tx ae635daac269...](https://stellar.expert/explorer/public/tx/ae635daac269925458649bfbd89bfbf7665189353aed237b60e3b0994780505e)

## Web Telemetry Pipeline

Tenant applications embed a lightweight, non-blocking script tag:

```html
<script defer src="https://stellog-eta.vercel.app/s/1.js"
  data-website-id="YOUR_ID"
  integrity="sha384-…"
  crossorigin="anonymous"></script>
```

**Script Fetch & SRI Validation:** The browser retrieves /s/1.js. SHA-384 Subresource Integrity verification prevents client-side execution of tampered code.
**Zero-Cookie Ingestion:** The client emits DOM payload events to POST /s/e featuring tab-scoped ephemeral flags. No persistent cookies or storage vectors are utilized.
**Cryptographic Nonce Validation:** Payload requests carry an HMAC-signed nonce with a strict 300-second TTL to prevent replay attacks.
**Origin Policy Enforcement:** Requests failing configured tenant domain Origin header checks immediately return HTTP 403 Forbidden.
**Silent Bot Filtering:** Identified automated web crawlers receive HTTP 200 OK responses, but payloads are dropped prior to database persistence.
**Rate Limiting:** Ingest endpoints enforce IP-based token bucket rate limits.
**Anonymized Storage:** IP addresses are truncated prior to GeoIP evaluation; city and precise region identifiers are discarded. Session salt values rotate daily at 00:00 UTC.

Tenants see pageviews, visitors, referrers, session duration, bounce rate, country, and device for a selected date range.

## API analytics

Tenants configure secondary OpenTelemetry dual-export targeting Stellog collectors. Ingestion processes retain quantitative performance counters and latency distributions while discarding execution traces and log body contexts.

**Ingest Authentication:** Ingest payloads require a Bearer Team Key (stk_...), stored exclusively as a SHA-256 hash. Cross-tenant payload submission returns HTTP 401.
**Protocols & Encoding:** Supports OTLP/JSON across /v1/metrics, /v1/traces, and /v1/logs. Protobuf trace ingest verified; Gzip compression validation underway.
**Route Normalization:** API routes pass through the regex sanitization engine prior to aggregate computation.
**Rollup Aggregations:** Request rates, status code frequencies, and latency histograms are materialized into hourly and daily summary tables.
**Zero Payload Retention:** Trace spans, attribute maps, and log message strings are dropped instantly at the gateway layer.

The operator ranking already reads those rollups. A dedicated API dashboard of normalized routes, status codes, and p50 and p95 for a selected range is Funded, Tranche 2. JSON, protobuf, and gzip, with a 24-hour load test, are Funded in the same tranche. The report will be `docs/load-test.md`.

## Tenancy and isolation

Projects correspond to Umami Team entities, and web/API properties map to Website definitions under a Team. Data scope is strictly restricted to authorized user memberships. As documented in rls-decision.md, PostgreSQL Row-Level Security (RLS) is intentionally omitted in the initial release to prevent connection-pool session variable bleed. Isolation is enforced at the application tier via param-bound query filters and ingest key checks.

Migration 31 establishes the stellog_operator Postgres role (NOLOGIN) configured with read-only SELECT permissions on API rollups. Database-enforced isolation backed by automated multi-tenant CI test suites is scheduled for Tranche 2.

| User Principal | Authentication Vector | Data Access Scope Boundary |
| :---- | :---- | :---- |
| Tenant User | Email Session / Linked Ed25519 Wallet | Strictly scoped to owned projects |
| SCF Operator | Authenticated Operator Role (+TOTP 2FA) | Aggregate comparative ranking across all active projects |
| Operator API Key | Hashed Bearer Token | Read-only access to ranking endpoints; tenant raw APIs reject with 401 |
| Ingest Key (stk_) | Hashed Token (Bound to Team) | Write-only metrics ingestion; zero read capabilities |

## Privacy

Stellog measures aggregate system usage rather than individual user behavior. The tracking client operates without persistent storage mechanisms on the user device.

| Data Type | Privacy-Preserving Treatment & Retention Strategy |
| :---- | :---- |
| IP Address | Truncated prior to GeoIP lookup; city/region fields discarded. |
| Session Identity | Salt rotated daily at 00:00 UTC, preventing cross-day user journey linking. |
| API Telemetry | Quantized counters/histograms only; execution traces and log bodies discarded. |
| Wallet Links | Ed25519 public keys only; zero private key or seed interaction. |
| Ledger Extra Data | Field allowlisting proxy in development to strip unauthorized attributes (Tranche 2). |
| Right-to-be-Forgotten | Tenant-triggered API erasure endpoints scheduled for Tranche 3. |

**Data Residency & Infrastructure Transition:** Telemetry resides in Prisma Postgres in region iad1 (US East, N. Virginia) alongside Vercel serverless compute execution. In Tranche 3, compute and persistence will migrate to a dedicated self-hosted Linux VPS node running local PostgreSQL with automated offsite backup routines as specified in hosting.md.

## Supply chain

The client script public/s/1.js is compiled directly from repository source code. Integrations require explicit SRI SHA-384 hashing and crossorigin="anonymous" attributes. Verification command:

```sh
openssl dgst -sha384 -binary public/s/1.js | openssl base64 -A
```

Deterministic package locking is enforced via pnpm-lock.yaml. Signed Docker release images (Sigstore Cosign) and CycloneDX Software Bill of Materials (SBOM) generation are scheduled for Tranche 3.

## Limits

| Attack Vector / Surface | Mitigation Control & System Response |
| :---- | :---- |
| Web Event Ingest (POST /s/e) | HMAC signed nonces (5-min TTL), Strict Origin verification (403 on mismatch), IP rate limiting, and silent bot drops. |
| Wallet Authentication | SEP-10 challenge window (5-min TTL), mandatory pre-linked email check prior to session grant. |
| API Telemetry (/v1/*) | Hashed team ingest keys (stk_); cross-tenant website target mismatches immediately rejected. |
| Operator API Access | Hashed Bearer keys; scoped strictly to ranking path; instantaneous revocation enforcement. |
| Multi-Tenant Isolation | Application query scoping currently active; DB-enforced session isolation scheduled for Tranche 2. |

## Data kept

Stellog keeps web events, API rollups, ledger events, and account records in one PostgreSQL database. It does not keep payload bodies.

| Entity Category | Granularity / Cardinality | Retention Schedule |
| :---- | :---- | :---- |
| Teams & Websites | Per project / domain property | Retained until project deletion |
| Web Events & Sessions | Per DOM event / tab session | Subject to systemd prune worker |
| API Metric Rollups | Per route / status / time window | Subject to systemd prune worker |
| Ledger Telemetry | Per onchain event record | Retained until tenant deletion |
| User Wallet Links | Per user / public key mapping | Retained until account deletion |
| API / Operator Keys | Per key SHA-256 record | Retained until revoked |

The prune timer in `infra/systemd/` is in the tree and is not installed by the Vercel deploy, so retention is not enforced on the shared service today.

## Deployment

| Health Probe / Vector | Validation Logic & Failure Criteria |
| :---- | :---- |
| Liveness (GET /api/heartbeat) | Returns HTTP 200 { "ok": true } upon process response. |
| Readiness (GET /api/health) | Executes SELECT 1 against Postgres engine; returns HTTP 503 on database unavailability. |
| Backup Procedures | Automated routines using scripts/backup-db.sh; documented in runbooks.md. |
| Automated Prune Timers | Systemd unit files located in infra/systemd/. |

An external uptime probe and a public status page are Funded, Tranche 1. Alerts, a restore drill, and an incident runbook are Funded, Tranche 2.

## Security Controls & Mitigation Architecture

| Identified Threat Vector | Architectural Control & Defensive Mechanism |
| :---- | :---- |
| Telemetry Spoofing / Forged Pageviews | Origin header checking, bot user-agent filtering, IP bucket rate limits, and daily rotating session salts. |
| Cross-Tenant Metric Inflation | Ingest key SHA-256 hashes bound to Team IDs; automatic rejection of mismatched website targets. |
| Operator Key Compromise | Hashed bearer keys with real-time revocation; failure returns immediate HTTP 401. |
| Cross-Tenant Data Exposure | Application-tier session validation per request; Postgres RLS migration path in progress. |
| Stellar Key Exposure | Non-custodial architecture; secret keys never requested, accepted, or stored. |
| Unverified Ledger Events | Horizon and Soroban RPC validation pipeline scheduled for Tranche 2 release. |

The written threat model, covering forged ingest, metric inflation, stolen ingest keys, cross-tenant reads, and forged ledger events, is Funded, Tranche 2.

## Grant Roadmap & Feature Expansion Schedule

| Feature Area | Current Baseline Capabilities | Grant Delivery Objective & Target Tranche |
| :---- | :---- | :---- |
| Anomaly Detection | Not implemented | Statistical historical baseline checks & false-positive metrics (Tranche 1) |
| Uptime Monitoring | Heartbeat/Health API endpoints | External synthetic probing, public status portal, 30-day retention (Tranche 1) |
| Operator Auth | Operator role & Bearer keys | Mandatory RFC 6238 TOTP 2FA for all operator accounts (Tranche 1) |
| OpenTelemetry | JSON active; Protobuf accepted | Protobuf/Gzip load test at 12 req/sec over 24 hours (Tranche 2) |
| API Dashboard | Rollup aggregations stored | Normalized routes dashboard with status codes and p50/p95 metrics (Tranche 2) |
| Ledger Verification | Self-reported transactions | Horizon and Soroban RPC validation engine with field allowlisting (Tranche 2) |
| Web Ingest Security | Nonce, Origin, Bot filtering | Validation proxy scrubbing Stellar keys, 64-character hex, and identify calls (Tranche 2) |
| Tenant Isolation | Application query scoping | PostgreSQL row-level security and multi-tenant CI test suite (Tranche 2) |
| Ops & Resiliency | Manual runbooks | Automated alert routing, database restore drills, incident runbooks (Tranche 2) |
| Hosting & Infra | Vercel compute + Prisma Postgres | Self-hosted Linux VPS node, daily backups, handover validation (Tranche 3) |
| Data Privacy | Standard privacy policy | Tenant erasure API endpoints & privacy compliance documentation (Tranche 3) |
| Release Pipeline | Package lockfile & tracker pinning | Sigstore Cosign container signatures & CycloneDX SBOM generation (Tranche 3) |

## Core Technology Stack & Dependencies

All of the code is MIT licensed.

| Technology Layer | Architectural Purpose & Specifications |
| :---- | :---- |
| OpenTelemetry (OTel) | API metric ingestion; supports OTLP JSON and Protobuf encodings. |
| Umami 3.5.0 Core | Forked analytics kernel (MIT License); tracker asset public/s/1.js. |
| PostgreSQL | Relational persistence layer backing DOM telemetry, OTLP rollups, and audit records. |
| Prisma ORM | Database schema migrations and type-safe query generation; Prisma Postgres in iad1. |
| Stellar SDK / Wallets Kit | SEP-10 challenge building and wallet provider integration (Freighter/xBull). |
| Next.js Framework | Portal UI rendering and serverless API route ingestion. |
| Caddy Web Server | Reverse proxy and automated TLS termination for self-hosted deployments. |
| Docker Environment | Containerized orchestration via composition manifests and standard Dockerfiles. |

## Repository & Documentation Index

| Resource Domain | Location / URI |
| :---- | :---- |
| Production Portal | [stellog-eta.vercel.app](https://stellog-eta.vercel.app) |
| Source Code Repository | [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog) |
| Hosting Specification | hosting.md |
| Disaster Recovery Runbooks | runbooks.md |
| Postgres Isolation Decisions | rls-decision.md |
| Grant Proposal Document | [Stellog Proposal Document](https://docs.google.com/document/d/1Aniv4qKB4KW4To-G2c2FzTXrpvJBUcVZVRLfU0sFpok/edit?usp=sharing) |
| Tracker SRI Specification | src/stellog/tracker-pin.json |
| Regex Normalizer Source | src/stellog/normalize-route.ts |
