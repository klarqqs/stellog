# Stellog --- Technical Architecture & System Specifications

> **Document purpose:** Technical overview of Stellog's architecture,
> telemetry pipelines, Stellar integration, privacy controls, security
> boundaries, deployment model, and grant-funded roadmap.

![Sample of the operator view. The figures in this picture are not live
measurements.](images/overview.jpg)

Stellog is a zero-trust, high-throughput, multi-tenant web and API
telemetry analytics platform purpose-built for Stellar ecosystem
projects. Derived from Umami 3.5.0, it ingests, normalizes, and
aggregates client-side DOM events and server-side OpenTelemetry payloads
into a unified PostgreSQL persistence tier running on Prisma Postgres
(region `iad1`).

Architectural boundaries enforce strict non-custodial operations:
Stellog never accesses, processes, or persists tenant Stellar secret
keys, seed phrases, or active wallet credentials.

-   **Production deployment:**
    [stellog-eta.vercel.app](https://stellog-eta.vercel.app)
-   **Source repository:**
    [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog)
-   **Infrastructure and deployment specifications:** `hosting.md`

The operational telemetry console renders real-time, multi-tenant
aggregate metrics across pageviews, unique visitors, OTLP ingestion
rates, and p50/p95/p99 latency metrics, alongside Stellar Community Fund
(SCF) comparative rankings. The figures in the sample visualization
above are mock data from validation testing, not live measurements.

## Table of Contents

1.  [System Status Definitions](#1-system-status-definitions)
2.  [System Capabilities](#2-system-capabilities)
3.  [Architecture Overview](#3-architecture-overview)
4.  [Stellar Network Integration](#4-stellar-network-integration)
5.  [Web Telemetry Pipeline](#5-web-telemetry-pipeline)
6.  [API Analytics and
    OpenTelemetry](#6-api-analytics-and-opentelemetry)
7.  [Tenancy and Access Isolation](#7-tenancy-and-access-isolation)
8.  [Privacy and Data Handling](#8-privacy-and-data-handling)
9.  [Security Controls and Threat
    Mitigation](#9-security-controls-and-threat-mitigation)
10. [Data Retention](#10-data-retention)
11. [Deployment and Operations](#11-deployment-and-operations)
12. [Software Supply Chain](#12-software-supply-chain)
13. [Grant Roadmap](#13-grant-roadmap)
14. [Technology Stack](#14-technology-stack)
15. [Repository and Documentation
    Index](#15-repository-and-documentation-index)

------------------------------------------------------------------------

## 1. System Status Definitions

The following classifications distinguish functionality deployed in the
production environment from work planned under grant deliverables.

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  **Live**                            Functionality currently deployed
                                      and active in the production
                                      cluster.

  **Funded**                          Feature specifications under active
                                      development via grant deliverables,
                                      pending repository integration.
  -----------------------------------------------------------------------

Where a capability has mixed status, the table identifies which parts
are live and which remain funded.

## 2. System Capabilities

  -----------------------------------------------------------------------
  Requirement domain      Technical               Status
                          implementation          
  ----------------------- ----------------------- -----------------------
  Multi-tenant isolation  Logical team            Live
  and operator view       partitioning via Umami  
                          domain entities. Tenant 
                          boundaries with         
                          centralized SCF         
                          operator comparative    
                          aggregation.            

  Web telemetry core      Umami 3.5.0             Live
                          microservice kernel     
                          integrated with         
                          PostgreSQL              
                          transactional           
                          persistence.            

  Cryptographic script    Zero-dependency         Live
  integrity               `public/s/1.js` tracker 
                          pinned with SHA-384     
                          Subresource Integrity   
                          (SRI) in                
                          `tracker-pin.json`.     

  First-party ingestion   Co-located payload      Live path; validation
  path                    ingestion at            suite funded
                          `POST /s/e` with        
                          cryptographic nonce     
                          validation to bypass    
                          ad-blocker heuristics.  

  Privacy and regulatory  Zero-cookie telemetry.  Live
  controls                Client IP truncation    
                          before GeoIP lookup.    
                          City/region truncation  
                          and daily UTC session   
                          salt rotation.          

  OpenTelemetry ingestion OTLP JSON endpoints     Live for JSON;
                          active; Protobuf        Protobuf/Gzip load test
                          payload stream support  funded
                          verified. Trace/log     
                          body data is dropped;   
                          metric aggregations are 
                          retained.               

  Stellar route           Regex pipeline          Live
  normalization           sanitizes G/C/M public  
                          keys, transaction       
                          hashes, UUIDs, and      
                          numeric IDs into        
                          standard tokens before  
                          storage.                

  Operator authentication Hashed Bearer API       Live
                          tokens with instant     
                          revocation, restricted  
                          to operator ranking     
                          routes.                 

  Open-source rigor       MIT License; repository Live
                          includes application    
                          code, integration       
                          suites, and deployment  
                          manifests.              

  Statistical anomaly     Deterministic rule      Funded --- Tranche 1
  detection               engine performing       
                          historical baseline     
                          drift analysis per      
                          project.                
  -----------------------------------------------------------------------

## 3. Architecture Overview

### 3.1 High-level dataflow

Client-side DOM events, server-side OTLP metrics, and reported Stellar
ledger occurrences enter a centralized PostgreSQL persistence engine.
Analytics endpoints compute isolated tenant rollups and comparative SCF
operator rankings. On-chain transaction references link dynamically to
Stellar Expert for independent auditability.

A pageview, an OpenTelemetry export, and a reported ledger event all
land in the same PostgreSQL database. Tenant dashboards and the operator
ranking read from that database. A reported transaction hash links out
to Stellar Expert.

``` mermaid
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

### 3.2 Core subsystem responsibilities

  -----------------------------------------------------------------------
  Subsystem               Function and technical  Status
                          specification           
  ----------------------- ----------------------- -----------------------
  Web tracker client      Zero-dependency client  Live
  (`public/s/1.js`)       script; tracks          
                          pageviews, referrers,   
                          and tab-bound ephemeral 
                          sessions. SRI SHA-384   
                          integrity verified.     

  Web ingestion gateway   Validates signed        Live
  (`POST /s/e`)           cryptographically       
                          generated nonces,       
                          Origin headers, bot     
                          user-agents (silent     
                          drop), and IP bucket    
                          rate limits.            

  OTel collector pipeline Ingests metric counters Live (JSON)
  (`/v1/*`)               and HDR-style latency   
                          histograms. Discards    
                          log bodies, payload     
                          content, and execution  
                          traces on arrival.      

  Ledger telemetry        Receives                Live
  (`POST /api/send`)      tenant-reported         
                          protocol events, such   
                          as wallet creation and  
                          contract invocation.    

  PostgreSQL engine       Prisma Postgres in      Live
                          region `iad1`; unified  
                          schema backing DOM      
                          events, OTLP rollups,   
                          and audit records.      

  Analytics dashboards    Isolated tenant         Live
                          reporting views and     
                          global SCF operator     
                          comparative analytics.  

  Anomaly detection       In-memory statistical   Funded --- Tranche 1
  engine                  rules evaluating        
                          deviation against       
                          tenant historical       
                          moving averages.        
  -----------------------------------------------------------------------

## 4. Stellar Network Integration

Stellar is integrated in four areas: wallet sign-in, reported ledger
events, route normalization, and the production reference reporter on
mainnet.

### 4.1 Non-custodial SEP-10 wallet authentication

Authentication uses a modified SEP-10 challenge-response flow
implemented through `WebAuth.buildChallengeTx` in
`src/lib/starlog-accounts.ts`.

Challenges expire after 300 seconds. To prevent identity squatting,
wallet addresses must be linked to a pre-verified email account before
wallet challenge sign-in.

  -----------------------------------------------------------------------
  Component                           Implementation
  ----------------------------------- -----------------------------------
  Wallet provider interface           Stellar Wallets Kit 2.8.0
                                      integration supporting Freighter
                                      and xBull, bundled in
                                      `public/wallet.js`.

  Account linking requirement         Public keys must be pre-associated
                                      with an authenticated email account
                                      under Account Settings.

  Cryptographic server key            Configured through
                                      `STELLAR_AUTH_SECRET`. If missing
                                      in production, wallet
                                      authentication routes automatically
                                      disable.

  Persistence and non-custodial       Only Ed25519 public keys are
  boundary                            stored. Cryptographic signatures
                                      are verified statelessly; secret
                                      keys never cross the wire.
  -----------------------------------------------------------------------

### 4.2 Verified ledger telemetry and event tracking

Tenants submit high-level ledger occurrences through the API, including:

-   `wallet_created`
-   `trustline_added`
-   `tx_sent`
-   `tx_received`

Telemetry captures the network target (`mainnet` or `testnet`), asset
code, execution status, and transaction hash. Transaction hashes link
directly to Stellar Expert.

#### Verification and security constraints

**On-chain verification engine --- Funded, Tranche 2**

Incoming transaction hashes will be validated asynchronously against
Horizon REST endpoints (for registered G account keys) and Soroban RPC
nodes (for registered C contracts). The process will mark events as
verified or unverified.

**Strict metadata allowlisting --- Funded, Tranche 2**

An ingestion proxy will scrub payload extras, ensuring metadata such as
arbitrary text or personal identifiers is stripped before storage.

> **Current limitation:** Automatic capture of Wallets Kit events is not
> built. If a project does not send an event, the ledger remains empty.
> The grant adds an opt-in package that reports wallet name, network,
> and outcome only; it does not send addresses.

### 4.3 Route normalization

Stellar addresses, contract hashes, and transaction identifiers in URL
paths are sanitized by `src/stellog/normalize-route.ts` before database
insertion. This protects user privacy and prevents metric fragmentation.

  Raw path segment                         Normalized replacement
  ---------------------------------------- ------------------------
  Stellar account public key (`G...`)      `{account}`
  Soroban contract ID (`C...`)             `{contract}`
  Muxed account identifier (`M...`)        `{muxed}`
  UUID (v4/v7 standards)                   `{uuid}`
  Hexadecimal hash (64-character string)   `{hash}`
  Numeric entity identifier                `{id}`

### 4.4 Production reference implementation: mainnet verification

Obba, a production WhatsApp conversational agent operating on Stellar
mainnet, serves as the live reference integration. After completing
on-chain transactions, Obba emits telemetry to `POST /api/send`.

The following reference transactions validate end-to-end functionality:

  -------------------------------------------------------------------------------------------------------------------------------------------------------------------
  Event                               Reference transaction
  ----------------------------------- -------------------------------------------------------------------------------------------------------------------------------
  Wallet initialization               [e2d5f396a76a...](https://stellar.expert/explorer/public/tx/e2d5f396a76a984bd8a2709a3829b6375c5dbe6665045ac61b615c529a09a68c)

  USDC trustline creation             [0f20091cbb7b...](https://stellar.expert/explorer/public/tx/0f20091cbb7bd01c6198952be7485e3e0074bce952187b50b6194bc76ea28f0a)

  Value transfer (2.00 USDC)          [ae635daac269...](https://stellar.expert/explorer/public/tx/ae635daac269925458649bfbd89bfbf7665189353aed237b60e3b0994780505e)
  -------------------------------------------------------------------------------------------------------------------------------------------------------------------

## 5. Web Telemetry Pipeline

Tenant applications embed a lightweight, non-blocking script:

``` html
<script defer src="https://stellog-eta.vercel.app/s/1.js"
  data-website-id="YOUR_ID"
  integrity="sha384-…"
  crossorigin="anonymous"></script>
```

### 5.1 Ingestion and processing

1.  **Script fetch and SRI validation:** The browser retrieves
    `/s/1.js`. SHA-384 Subresource Integrity verification prevents
    execution of tampered client-side code.
2.  **Zero-cookie ingestion:** The client emits DOM payload events to
    `POST /s/e` using tab-scoped ephemeral flags. No persistent cookies
    or storage vectors are used.
3.  **Cryptographic nonce validation:** Payload requests carry an
    HMAC-signed nonce with a strict 300-second TTL to prevent replay
    attacks.
4.  **Origin policy enforcement:** Requests that fail configured
    tenant-domain Origin checks immediately return HTTP `403 Forbidden`.
5.  **Silent bot filtering:** Identified automated web crawlers receive
    HTTP `200 OK` responses, but their payloads are dropped before
    database persistence.
6.  **Rate limiting:** Ingestion endpoints enforce IP-based token bucket
    rate limits.
7.  **Anonymized storage:** IP addresses are truncated before GeoIP
    evaluation. City and precise region identifiers are discarded.
    Session salt values rotate daily at `00:00 UTC`.

### 5.2 Tenant-facing web analytics

For a selected date range, tenants can view:

-   Pageviews
-   Visitors
-   Referrers
-   Session duration
-   Bounce rate
-   Country
-   Device

## 6. API Analytics and OpenTelemetry

Tenant applications configure secondary OpenTelemetry dual-export
targeting Stellog collectors. Ingestion retains quantitative performance
counters and latency distributions while discarding execution traces and
log-body contexts.

### 6.1 Ingestion specifications

  -----------------------------------------------------------------------
  Area                                Implementation
  ----------------------------------- -----------------------------------
  Ingest authentication               Payloads require a Bearer Team Key
                                      (`stk_...`), stored exclusively as
                                      a SHA-256 hash. Cross-tenant
                                      payload submission returns HTTP
                                      `401`.

  Protocols and encoding              Supports OTLP/JSON across
                                      `/v1/metrics`, `/v1/traces`, and
                                      `/v1/logs`. Protobuf trace ingest
                                      is verified; Gzip compression
                                      validation is underway.

  Route normalization                 API routes pass through the regex
                                      sanitization engine before
                                      aggregate computation.

  Rollup aggregations                 Request rates, status-code
                                      frequencies, and latency histograms
                                      are materialized into hourly and
                                      daily summary tables.

  Payload retention                   Trace spans, attribute maps, and
                                      log-message strings are dropped
                                      immediately at the gateway layer.
  -----------------------------------------------------------------------

### 6.2 Current scope and funded work

The operator ranking already reads the API rollups.

The following items are funded under **Tranche 2**:

-   A dedicated API dashboard showing normalized routes, status codes,
    and p50/p95 metrics for a selected range.
-   JSON, Protobuf, and Gzip validation through a 24-hour load test.
-   The resulting report will be published as `docs/load-test.md`.

## 7. Tenancy and Access Isolation

Projects correspond to Umami Team entities. Web/API properties map to
Website definitions under a Team. Data access is restricted to
authorized user memberships.

As documented in `rls-decision.md`, PostgreSQL Row-Level Security (RLS)
is intentionally omitted from the initial release to prevent
connection-pool session-variable bleed. Isolation is currently enforced
at the application tier through parameter-bound query filters and
ingest-key checks.

Migration 31 establishes the `stellog_operator` PostgreSQL role
(`NOLOGIN`), configured with read-only `SELECT` permissions on API
rollups. Database-enforced isolation, backed by automated multi-tenant
CI test suites, is scheduled for Tranche 2.

### 7.1 Principals and access boundaries

  -----------------------------------------------------------------------
  Principal               Authentication          Data access scope
  ----------------------- ----------------------- -----------------------
  Tenant user             Email session / linked  Strictly scoped to
                          Ed25519 wallet          owned projects

  SCF operator            Authenticated operator  Aggregate comparative
                          role (+ TOTP 2FA)       ranking across all
                                                  active projects

  Operator API key        Hashed Bearer token     Read-only access to
                                                  ranking endpoints;
                                                  tenant raw APIs reject
                                                  with `401`

  Ingest key (`stk_`)     Hashed token bound to   Write-only metrics
                          Team                    ingestion; no read
                                                  capabilities
  -----------------------------------------------------------------------

## 8. Privacy and Data Handling

Stellog measures aggregate system usage rather than individual user
behavior. The tracking client operates without persistent storage
mechanisms on the user's device.

### 8.1 Data minimization

  -----------------------------------------------------------------------
  Data type                           Privacy-preserving treatment
  ----------------------------------- -----------------------------------
  IP address                          Truncated before GeoIP lookup;
                                      city/region fields discarded.

  Session identity                    Salt rotated daily at `00:00 UTC`,
                                      preventing cross-day user-journey
                                      linking.

  API telemetry                       Quantized counters and histograms
                                      only; execution traces and log
                                      bodies discarded.

  Wallet links                        Ed25519 public keys only; no
                                      private-key or seed interaction.

  Ledger extra data                   Field-allowlisting proxy in
                                      development to strip unauthorized
                                      attributes (Tranche 2).

  Right to be forgotten               Tenant-triggered API erasure
                                      endpoints scheduled for Tranche 3.
  -----------------------------------------------------------------------

### 8.2 Data residency and infrastructure transition

Telemetry currently resides in Prisma Postgres in region `iad1` (US
East, N. Virginia), alongside Vercel serverless compute execution.

Under Tranche 3, compute and persistence will migrate to a dedicated
self-hosted Linux VPS node running local PostgreSQL with automated
offsite backup routines, as specified in `hosting.md`.

## 9. Security Controls and Threat Mitigation

The following table summarizes the identified threat surfaces and their
current or planned controls.

  -----------------------------------------------------------------------
  Threat vector                       Control and system response
  ----------------------------------- -----------------------------------
  Telemetry spoofing / forged         Origin-header checks, bot
  pageviews                           user-agent filtering, IP bucket
                                      rate limits, and daily rotating
                                      session salts.

  Cross-tenant metric inflation       Ingest-key SHA-256 hashes bound to
                                      Team IDs; automatic rejection of
                                      mismatched website targets.

  Operator-key compromise             Hashed Bearer keys with real-time
                                      revocation; failed authorization
                                      returns HTTP `401`.

  Cross-tenant data exposure          Application-tier session validation
                                      per request; PostgreSQL RLS
                                      migration path in progress.

  Stellar key exposure                Non-custodial architecture; secret
                                      keys are never requested, accepted,
                                      or stored.

  Unverified ledger events            Horizon and Soroban RPC validation
                                      pipeline scheduled for Tranche 2.
  -----------------------------------------------------------------------

### 9.1 Endpoint-level controls

  -----------------------------------------------------------------------
  Attack surface                      Mitigation and response
  ----------------------------------- -----------------------------------
  Web event ingestion (`POST /s/e`)   HMAC-signed nonces (5-minute TTL),
                                      strict Origin verification (`403`
                                      on mismatch), IP rate limiting, and
                                      silent bot drops.

  Wallet authentication               SEP-10 challenge window (5-minute
                                      TTL), mandatory pre-linked email
                                      check before session grant.

  API telemetry (`/v1/*`)             Hashed Team ingest keys (`stk_`);
                                      cross-tenant website-target
                                      mismatches are rejected.

  Operator API access                 Hashed Bearer keys scoped strictly
                                      to the ranking path; instantaneous
                                      revocation enforcement.

  Multi-tenant isolation              Application query scoping is
                                      active; database-enforced session
                                      isolation is scheduled for Tranche
                                      2.
  -----------------------------------------------------------------------

The written threat model, covering forged ingestion, metric inflation,
stolen ingest keys, cross-tenant reads, and forged ledger events, is
funded under Tranche 2.

## 10. Data Retention

Stellog keeps web events, API rollups, ledger events, and account
records in one PostgreSQL database. It does not retain payload bodies.

  -----------------------------------------------------------------------
  Entity                  Granularity             Retention
  ----------------------- ----------------------- -----------------------
  Teams and Websites      Per project / domain    Retained until project
                          property                deletion

  Web events and sessions Per DOM event / tab     Subject to systemd
                          session                 prune worker

  API metric rollups      Per route / status /    Subject to systemd
                          time window             prune worker

  Ledger telemetry        Per on-chain event      Retained until tenant
                          record                  deletion

  User wallet links       Per user / public-key   Retained until account
                          mapping                 deletion

  API / operator keys     Per key SHA-256 record  Retained until revoked
  -----------------------------------------------------------------------

> **Current operational limitation:** The prune timer in
> `infra/systemd/` is present in the repository but is not installed by
> the Vercel deployment. Retention is therefore not enforced on the
> shared service today.

## 11. Deployment and Operations

### 11.1 Health checks and operational procedures

  -----------------------------------------------------------------------
  Probe / operational vector          Validation and failure criteria
  ----------------------------------- -----------------------------------
  Liveness (`GET /api/heartbeat`)     Returns HTTP `200` with
                                      `{ "ok": true }` when the process
                                      responds.

  Readiness (`GET /api/health`)       Executes `SELECT 1` against
                                      PostgreSQL; returns HTTP `503` if
                                      the database is unavailable.

  Backups                             Automated routines using
                                      `scripts/backup-db.sh`, documented
                                      in `runbooks.md`.

  Automated prune timers              Systemd unit files located in
                                      `infra/systemd/`.
  -----------------------------------------------------------------------

### 11.2 Funded operational work

-   **Tranche 1:** External uptime probe and public status page.
-   **Tranche 2:** Alerting, a database restore drill, and an incident
    runbook.

## 12. Software Supply Chain

The client script `public/s/1.js` is compiled directly from repository
source code. Integrations require explicit SRI SHA-384 hashing and the
`crossorigin="anonymous"` attribute.

### 12.1 Tracker integrity verification

Run the following command to generate the SHA-384 digest:

``` sh
openssl dgst -sha384 -binary public/s/1.js | openssl base64 -A
```

Deterministic package locking is enforced through `pnpm-lock.yaml`.

### 12.2 Funded release controls

The following are scheduled for Tranche 3:

-   Signed Docker release images using Sigstore Cosign.
-   CycloneDX Software Bill of Materials (SBOM) generation.

## 13. Grant Roadmap

The roadmap below separates the current baseline from the funded
delivery objective.

  -----------------------------------------------------------------------
  Feature area            Current baseline        Grant delivery
                                                  objective
  ----------------------- ----------------------- -----------------------
  Anomaly detection       Not implemented         Statistical
                                                  historical-baseline
                                                  checks and
                                                  false-positive metrics
                                                  (Tranche 1)

  Uptime monitoring       Heartbeat and health    External synthetic
                          API endpoints           probing, public status
                                                  portal, and 30-day
                                                  retention (Tranche 1)

  Operator authentication Operator role and       Mandatory RFC 6238 TOTP
                          Bearer keys             2FA for all operator
                                                  accounts (Tranche 1)

  OpenTelemetry           JSON active; Protobuf   Protobuf/Gzip load test
                          accepted                at 12 requests/second
                                                  over 24 hours (Tranche
                                                  2)

  API dashboard           Rollup aggregations     Normalized-routes
                          stored                  dashboard with status
                                                  codes and p50/p95
                                                  metrics (Tranche 2)

  Ledger verification     Self-reported           Horizon and Soroban RPC
                          transactions            validation engine with
                                                  field allowlisting
                                                  (Tranche 2)

  Web ingestion security  Nonce, Origin, and bot  Validation proxy
                          filtering               scrubbing Stellar keys,
                                                  64-character hex
                                                  strings, and identify
                                                  calls (Tranche 2)

  Tenant isolation        Application query       PostgreSQL row-level
                          scoping                 security and
                                                  multi-tenant CI test
                                                  suite (Tranche 2)

  Operations and          Manual runbooks         Automated alert
  resiliency                                      routing, database
                                                  restore drills, and
                                                  incident runbooks
                                                  (Tranche 2)

  Hosting and             Vercel compute + Prisma Self-hosted Linux VPS
  infrastructure          Postgres                node, daily backups,
                                                  and handover validation
                                                  (Tranche 3)

  Data privacy            Standard privacy policy Tenant erasure API
                                                  endpoints and privacy
                                                  compliance
                                                  documentation (Tranche
                                                  3)

  Release pipeline        Package lockfile and    Sigstore Cosign
                          tracker pinning         container signatures
                                                  and CycloneDX SBOM
                                                  generation (Tranche 3)
  -----------------------------------------------------------------------

## 14. Technology Stack

All code is MIT licensed.

  -----------------------------------------------------------------------
  Technology                          Architectural purpose
  ----------------------------------- -----------------------------------
  OpenTelemetry (OTel)                API metric ingestion; supports OTLP
                                      JSON and Protobuf encodings.

  Umami 3.5.0 core                    Forked analytics kernel (MIT
                                      License); tracker asset at
                                      `public/s/1.js`.

  PostgreSQL                          Relational persistence layer
                                      backing DOM telemetry, OTLP
                                      rollups, and audit records.

  Prisma ORM                          Database schema migrations and
                                      type-safe query generation; Prisma
                                      Postgres in `iad1`.

  Stellar SDK / Wallets Kit           SEP-10 challenge building and
                                      wallet provider integration
                                      (Freighter/xBull).

  Next.js                             Portal UI rendering and serverless
                                      API route ingestion.

  Caddy                               Reverse proxy and automated TLS
                                      termination for self-hosted
                                      deployments.

  Docker                              Containerized orchestration through
                                      composition manifests and standard
                                      Dockerfiles.
  -----------------------------------------------------------------------

## 15. Repository and Documentation Index

  -------------------------------------------------------------------------------------------------------------------------------------------------
  Resource                            Location
  ----------------------------------- -------------------------------------------------------------------------------------------------------------
  Production portal                   [stellog-eta.vercel.app](https://stellog-eta.vercel.app)

  Source code repository              [github.com/klarqqs/stellog](https://github.com/klarqqs/stellog)

  Hosting specification               `hosting.md`

  Disaster recovery runbooks          `runbooks.md`

  PostgreSQL isolation decisions      `rls-decision.md`

  Grant proposal                      [Stellog Proposal
                                      Document](https://docs.google.com/document/d/1Aniv4qKB4KW4To-G2c2FzTXrpvJBUcVZVRLfU0sFpok/edit?usp=sharing)

  Tracker SRI specification           `src/stellog/tracker-pin.json`

  Regex normalizer source             `src/stellog/normalize-route.ts`
  -------------------------------------------------------------------------------------------------------------------------------------------------

------------------------------------------------------------------------

*End of document.*
