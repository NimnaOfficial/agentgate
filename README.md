<div align="center">

# 🛡️ AgentGate

**Enterprise Policy-Gated AI Agent Tool & Identity Gateway**

*Zero-trust OIDC/JWKS identity verification, two-layer API gateway governance, deterministic risk-tiered RBAC + OAuth2 scope enforcement, per-subject sliding-window quota protection, and a real-time Tactical Command HUD for governed AI agent actions.*

[![CI](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml/badge.svg)](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml)
![Live Demo](https://img.shields.io/badge/Live%20HUD-agentgatex.vercel.app-22D3EE?style=flat&logo=vercel&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=openapiinitiative&logoColor=white)
![OIDC](https://img.shields.io/badge/Identity-Choreo%20IAM%20%2F%20ThunderID%20PKCE-8B5CF6)
![Docker](https://img.shields.io/badge/Container-Non--Root%20UID%2010001-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-10B981)

**[Live Console](https://agentgatex.vercel.app)** · **[Architecture](docs/ARCHITECTURE.md)** · **[Deployment Runbook](docs/DEPLOYMENT.md)** · **[Backend Reference](backend/README.md)** · **[OpenAPI 3.0.3](backend/openapi.yaml)** · **[Security Policy](SECURITY.md)** · **[Changelog](CHANGELOG.md)**

</div>

---

## Table of Contents

1. [Executive Overview & Why AgentGate](#executive-overview--why-agentgate)
2. [Alignment with Enterprise Cloud Platform Pillars](#alignment-with-enterprise-cloud-platform-pillars)
3. [Production Architecture](#production-architecture)
4. [Security Model & 6-Point JWT Verification](#security-model--6-point-jwt-verification)
5. [Policy, RBAC & Error Matrix](#policy-rbac--error-matrix)
6. [Tactical Command HUD Capabilities](#tactical-command-hud-capabilities)
7. [API Contract Summary](#api-contract-summary)
8. [Local Quickstart (2 Minutes)](#local-quickstart-2-minutes)
9. [Production Cloud Deployment Overview](#production-cloud-deployment-overview)
10. [End-to-End Verification & Live Proof](#end-to-end-verification--live-proof)
11. [Repository Structure](#repository-structure)
12. [Contributing, Security & License](#contributing-security--license)

---
## Live Demo & Walkthrough

[![Watch the AgentGate Live Architecture Demo (1080p60)](./docs/demo-thumbnail.png)](https://vimeo.com/1258079647)

> **Watch Full 1080p60 Walkthrough on Vimeo:** [AgentGate — Live Zero-Trust Enforcement on Choreo](https://vimeo.com/1258079647)  
> **Live Production Console:** [agentgatex.vercel.app](https://agentgatex.vercel.app) · **Architecture Deep-Dive:** [Read on Dev.to](PASTE_YOUR_DEVTO_URL_HERE)

**Demo Highlights:**
* **0:00** — AgentGate HUD & Risk-Tiered Policy Registry
* **0:40** — Hybrid Architecture, Choreo Cloud IAM Roles & Global CORS Header Exposure
* **2:52** — Fail-Closed `401 UNAUTHENTICATED` Gate Verification
* **3:30** — Least-Privilege `viewer` PKCE Login (`200 ALLOWED`, `403 POLICY_DENIED`, `SCOPE: SELF`)
* **4:55** — `admin` High-Risk Execution (`200 ALLOWED`, `SCOPE: ORGANIZATION`, Redacted cURL)
* **5:51** — Per-Subject `12x` Burst (`429 RATE_LIMITED`, `X-RateLimit-Remaining: 0`, Active Cloud Gateway)
* **6:58** — 4-Pipeline CI & Verified 4-Layer Live Production Matrix

## Executive Overview & Why AgentGate

Autonomous AI agents are rapidly moving from passive text generation to **privileged operational execution**—inspecting production service telemetry, reading incident logs, and revoking live API credentials. Granting an LLM direct access to internal tools without a deterministic identity and policy boundary exposes production systems to prompt injection, privilege escalation, and unbounded abuse.

**AgentGate** enforces a strict, auditable, fail-closed **Policy Execution Boundary** between AI agent intent and downstream systems:

- **Zero-Trust Identity Gate**: Cryptographically validates OIDC/JWKS Bearer JWTs issued by **Choreo Cloud IAM (ThunderID)** or **Asgardeo** using 6-point verification (`RS256`/`ES256`/`PS256` signature, issuer, audience, `exp`/`nbf`, and mandatory `sub`)—failing closed (`401`/`500`) whenever tokens or JWKS configuration are invalid.
- **Deterministic Risk-Tiered Governance**: Every tool is registered in an explicit risk catalog (`LOW`, `MEDIUM`, `HIGH`). Even if an LLM proposes a destructive tool call, AgentGate deterministically blocks execution (`403 POLICY_DENIED`) unless the verified caller identity holds the required role or OAuth2 scope.
- **Per-Subject Quota Protection**: Enforces sliding-window rate limits keyed per verified `sub`, returning `429 RATE_LIMITED` with standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` headers.
- **Forensic Audit Isolation**: Every security outcome (`200`, `401`, `403`, `429`, `500`) records an immutable event correlated by `X-Request-Id` and sub-millisecond `hrtime` latency. `admin` callers receive organization-wide visibility (`scope: "organization"`); non-admins see strictly their own verified `sub` (`scope: "self"`).

---

## Alignment with Enterprise Cloud Platform Pillars

AgentGate is engineered to demonstrate all four pillars of modern cloud-native AI and API governance (built for **Choreo Labs / Choreo Cloud**):

| Platform Pillar | Concrete Implementation in AgentGate |
| --- | --- |
| **1. Govern every AI agent & AI service** | Explicit risk-tiered tool catalog (`LOW`, `MEDIUM`, `HIGH`) served dynamically via `GET /api/v1/policies`. Tool execution is physically gated behind `evaluatePolicy()`, preventing prompt-injected or unauthorized tool calls from touching downstream adapters. |
| **2. Govern & manage every API** | Versioned REST contract (`/api/v1/*`), Redocly-validated **OpenAPI 3.0.3** specification ([`backend/openapi.yaml`](backend/openapi.yaml)) imported into **Choreo API Management**, Envoy edge CORS & burst governance, per-subject quotas (`429`), Helmet security headers, and `X-Request-Id` distributed tracing. |
| **3. Connect agents with systems & data** | Clean separation between natural-language intent routing (`resolveToolFromPrompt`) and downstream execution adapters (`get_service_health`, `query_incident_logs`, `revoke_api_key`). Drop in OpenAI, Gemini, Anthropic, or MCP function calling without weakening the authorization boundary. |
| **4. Secure every identity** | Browser **OAuth2 PKCE (`S256`)** sign-in via lazy-loaded `@thunderid/browser` against **Choreo Cloud IAM**, 6-point cryptographic JWT validation (`jose`) with zero-privilege default (`roles: []` → `403`), screen-safe raw JWT masking in the UI, and strict subject-level audit isolation. |

---

## Production Architecture

AgentGate runs in production across four decoupled cloud components with defense-in-depth at both the API gateway edge and application runtime:

```mermaid
flowchart LR
    subgraph Browser["Operator / Reviewer Browser"]
        HUD["Vercel SPA · React 19 Tactical HUD (agentgatex.vercel.app)"]
        SDK["@thunderid/browser (Lazy PKCE S256 Chunk)"]
        HUD -. "Lazy dynamic import" .-> SDK
    end

    IDP["Choreo Cloud IAM (ThunderID OIDC · RS256 / ES256 JWKS)"]
    GW["Choreo API Management Cloud Gateway (Envoy · OpenAPI 3.0.3 · CORS · Insights)"]

    subgraph Backend["Render Container Runtime (Node 20 · Non-Root UID 10001 · Express + TS)"]
        direction TB
        TR["1. Tracing (X-Request-Id + hrtime)"]
        AUTH["2. 6-Point OIDC / JWKS Gate (Fail-Closed)"]
        VAL["3. Strict Payload & Tool Schema Validator"]
        RL["4. Per-Subject Sliding-Window Quota Limiter"]
        POL["5. Deterministic RBAC + OAuth2 Scope Engine"]
        EXEC["6. Governed Downstream Tool Adapters"]
        AUD[("Identity-Scoped Audit Ring Buffer")]

        TR --> AUTH --> VAL --> RL --> POL --> EXEC
        AUTH -. "401 / 500" .-> AUD
        RL -. "429" .-> AUD
        POL -. "403" .-> AUD
        EXEC -- "200" --> AUD
    end

    subgraph Tools["Governed Downstream Capabilities"]
        T1["get_service_health · LOW"]
        T2["query_incident_logs · MEDIUM"]
        T3["revoke_api_key · HIGH"]
    end

    SDK -- "1. PKCE S256 Authorize + Token Exchange" --> IDP
    IDP -- "2. Signed RS256 Access JWT (roles + email)" --> HUD
    HUD -- "3. Authorization: Bearer JWT" --> GW
    GW -- "4. Proxied Request + Headers" --> TR
    AUTH -. "Remote JWKS Keyset Verify" .-> IDP
    EXEC --> T1 & T2 & T3
```

> Deep-dive sequence diagrams, scaling patterns (Redis rate limiter & SIEM audit streaming), and LLM function-calling integration details live in **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)**.

---

## Security Model & 6-Point JWT Verification

In production (`AUTH_MODE=oidc`, the fail-closed default), every protected request (`POST /api/v1/agent/execute`, `GET /api/v1/audit`) enforces all six cryptographic checks in [`backend/src/auth.ts`](backend/src/auth.ts):

1. **Remote JWKS Signature Verification**: Cryptographically verified via `jose` `createRemoteJWKSet` against `OIDC_JWKS_URI`.
2. **Strict Asymmetric Algorithm Allow-List**: Only `RS256`, `RS384`, `RS512`, `ES256`, `ES384`, `ES512`, and `PS256` are accepted—blocking `alg=none` and symmetric `HS*` downgrade attacks while supporting Choreo IAM's live `RS256` and `ES256` keys.
3. **Structural Validity & Mandatory Subject**: Rejects malformed tokens or missing/blank `sub` claims with `401 INVALID_TOKEN`.
4. **Tight Lifetime Enforcement**: Validates `exp` and `nbf` with a 5-second `clockTolerance`.
5. **Pinned Issuer (`iss`)**: Matches the exact `OIDC_ISSUER` returned by `.well-known/openid-configuration`.
6. **Pinned Audience (`aud`)**: Matches `OIDC_AUDIENCE` (your Choreo IAM Client ID) to prevent cross-application token reuse within the same IAM tenant.

### Additional Non-Negotiable Invariants
- **Zero-Privilege Default**: A verified JWT with no recognized roles or tool scopes receives `roles: []` and is denied with `403 POLICY_DENIED` plus a diagnostic `hint` explaining how to expose `roles` in Choreo IAM Access Token attributes.
- **Demo Mode Strictly Opt-In**: `AUTH_MODE=demo` (`X-Demo-Role`) is ignored completely in `AUTH_MODE=oidc` (`401`). When enabled locally, it emits a startup warning, reports `"authMode": "demo"` on `/api/v1/health`, and renders a persistent **DEMO MODE ACTIVE** ribbon in the HUD.
- **Hardened Container Image**: Multi-stage Node 20 Alpine [`backend/Dockerfile`](backend/Dockerfile) running as numeric non-root **`USER 10001`** (passes Choreo container security scans) with a native `HEALTHCHECK` probing `/api/v1/health`.

Full threat model and vulnerability disclosure policy: **[`SECURITY.md`](SECURITY.md)**.

---

## Policy, RBAC & Error Matrix

### Tool Governance Matrix

| Tool | Risk Tier | Required OAuth2 Scope | Allowed Roles | `viewer` | `operator` | `admin` |
| --- | :---: | --- | --- | :---: | :---: | :---: |
| `get_service_health` | 🟢 **LOW** | `agent:read` | `viewer`, `operator`, `admin` | ✅ `200` | ✅ `200` | ✅ `200` |
| `query_incident_logs` | 🟠 **MEDIUM** | `logs:read` | `operator`, `admin` | ⛔ `403` | ✅ `200` | ✅ `200` |
| `revoke_api_key` | 🔴 **HIGH** | `admin:revoke` | `admin` | ⛔ `403` | ⛔ `403` | ✅ `200` |

- **Evaluation Rule**: Allowed if the verified caller holds **either** `requiredScope` **or** an `allowedRoles` match.
- **Claim Normalization**: Parses `roles`, `groups`, `role`, and `realm_access.roles` across JSON arrays, comma/space-separated strings (`"viewer, operator"`), and WSO2/Asgardeo prefixes (`Application/admin`, `Internal/operator`).

### Deterministic Gateway Status Codes

| Condition | HTTP | Error Code | Audit Recorded |
| --- | :---: | --- | :---: |
| Tool authorized & executed | `200` | — (`decision: "ALLOWED"`) | ✅ |
| Invalid JSON, empty/oversized prompt (`>1000`), unknown tool, invalid `targetService` | `400` | `BAD_REQUEST` / `INVALID_JSON` | — |
| Missing/empty Bearer token or `X-Demo-Role` in `oidc` mode | `401` | `UNAUTHENTICATED` | ✅ |
| Bad signature, expired, wrong `iss`/`aud`, missing `sub`, disallowed `alg` | `401` | `INVALID_TOKEN` | ✅ |
| Role & scope insufficient for tool risk tier | `403` | `POLICY_DENIED` | ✅ |
| Unknown route | `404` | `NOT_FOUND` | — |
| Per-subject sliding-window quota exceeded (`X-RateLimit-Remaining: 0`, `Retry-After`) | `429` | `RATE_LIMITED` | ✅ |
| `AUTH_MODE=oidc` without valid `OIDC_JWKS_URI` (fail-closed) | `500` | `OIDC_NOT_CONFIGURED` | ✅ |

---

## Tactical Command HUD Capabilities

Live at **[`https://agentgatex.vercel.app`](https://agentgatex.vercel.app)** (`frontend/` — React 19 + Vite + TypeScript):

- **Interactive 3D Orbital Policy Core**: Real-time 1,750-dot Fibonacci dot-matrix `<canvas>` sphere with drag-to-orbit inertia, calibrated compass ticks, holographic scanline, live plotted nodes (`CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, `AUTH-GATEWAY`), animated orbital trajectories, and verdict-reactive shockwaves & laser beams (`200` emerald, `401` amber, `403` crimson, `429` violet).
- **One-Click Choreo IAM PKCE Sign-In + Screen-Safe JWT Masking**: Dynamically lazy-loads `@thunderid/browser` (`79.4 kB` gzip async chunk, memoized against React 19 StrictMode double-effects). Auto-masks raw Bearer tokens (`[MASKED FOR SCREEN SAFETY]`) with `[REVEAL TOKEN]` / `[MASK TOKEN]` toggle while displaying decoded Header, Payload, `roles`, `scopes`, and a live ticking `VALID` / `EXPIRED` countdown.
- **6-Stage Execution Pipeline Trace**: Highlights the exact stage (`IDENTITY → AUTH GATE → QUOTA → POLICY → EXECUTE → AUDIT LOG`) where every request passed or halted.
- **One-Click Security Lifecycle & Hands-Free Auto-Tour**: Trigger `01 Zero-Trust (401)`, `02 PrivEsc Block (403)`, `03 Admin Execute (200)`, and `04 Quota Burst (429)` individually or replay all four sequentially via **`▶ RUN FULL TOUR`**.
- **Real-Time Analytics Panels**:
  - Top KPI telemetry strip with live ticking **Subject Quota** sliding-window reset countdown.
  - `[A]` **Live Policy Registry** hydrated from `GET /api/v1/policies` with per-identity predictions and `EXEC ▶`.
  - `[B]` **Evaluation Latency Waveform** (live SVG telemetry curve + `P95` latency).
  - `[C]` **Decision Telemetry** (`PAYLOAD JSON` | `HEADERS` | auto-generated **`CURL`** command + Copy).
  - `[E]` **Decision Density Matrix** (radial-glow Tool × HTTP Verdict heatmap).
  - `[F]` **Identity-Scoped Forensic Audit Log** (status filter pills, instant search, expandable forensic details with `auditId`/`requestId`, Refresh, Copy JSON, and Export JSON).
- **Keyboard Shortcut**: Press `Ctrl+Enter` (`⌘+Enter` on macOS) inside the Command Deck prompt to execute immediately.

---

## API Contract Summary

Full Redocly-validated OpenAPI 3.0.3 contract: **[`backend/openapi.yaml`](backend/openapi.yaml)**.

| Method | Path | Auth | Exposed Response Headers |
| --- | --- | :---: | --- |
| `GET` | `/api/v1/health` | Public (`security: []`) | `X-Request-Id` |
| `GET` | `/api/v1/policies` | Public (`security: []`) | `X-Request-Id` |
| `POST` | `/api/v1/agent/execute` | `Bearer JWT` | `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After` (`429`) |
| `GET` | `/api/v1/audit?status=&limit=` | `Bearer JWT` | `X-Request-Id` |

---

## Local Quickstart (2 Minutes)

**Prerequisites:** Node.js `20+` and npm `10+`.

```bash
git clone https://github.com/NimnaOfficial/agentgate.git
cd agentgate
```

### Option A — Instant Local Evaluation (Opt-In Demo Mode)

```bash
# Terminal 1 — Backend (http://localhost:8080)
cd backend
npm ci
cp .env.example .env      # defaults to AUTH_MODE=demo for local evaluation
npm run dev

# Terminal 2 — Frontend Tactical HUD (http://localhost:5173)
cd frontend
npm ci
npm run dev
```

### Option B — Live Local Choreo IAM (Zero-Trust OIDC Mode)

Configure gitignored `backend/.env` with `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_JWKS_URI`, and `OIDC_AUDIENCE`, and configure gitignored `frontend/.env.local` with `VITE_CHOREO_IAM_BASE_URL` and `VITE_CHOREO_CLIENT_ID` (see **[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)** for the exact templates).

### Run the Complete Automated Verification Suite

```bash
# From the repository root:
npm run verify
```

Executes backend + frontend TypeScript checks, all **11** backend integration tests (including live ephemeral RS256 JWKS verification), frontend ESLint, and both production builds.

---

## Production Cloud Deployment Overview

AgentGate supports two clean production topologies—fully documented step-by-step in **[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)**:

1. **Choreo Cloud Native**: Deploy `backend/` as a Choreo Container Service (`Dockerfile`, `USER 10001`, port `8080`, `openapi.yaml`) + `frontend/` as a Choreo Web App + **Choreo Cloud IAM** (`ThunderID`).
2. **Hybrid Cloud (Live Production Reference)**:
   - **Identity Provider**: **Choreo Cloud IAM** (OIDC `RS256`/`ES256` JWKS + PKCE `S256` + Access Token `roles`/`email` attributes).
   - **API Gateway & Observability**: **Choreo API Management Cloud Gateway** (Envoy proxy with CORS preflight `204` + **Choreo Insights** analytics).
   - **Backend Origin**: **Render** Docker Web Service (`backend/Dockerfile`, `AUTH_MODE=oidc`, `TRUST_PROXY=true`).
   - **Frontend SPA**: **Vercel** (`frontend/`, Vite build, `VITE_API_BASE_URL` pointing to the Choreo Cloud Gateway invoke URL).

---

## End-to-End Verification & Live Proof

### Live Automated Smoke Verifier ([`backend/scripts/verify-live.mjs`](backend/scripts/verify-live.mjs))

```bash
# Unauthenticated & fail-closed verification (5 checks)
node backend/scripts/verify-live.mjs --base-url https://<your-gateway-or-backend-url>

# Full authenticated policy & audit verification (9 checks)
node backend/scripts/verify-live.mjs \
  --base-url https://<your-gateway-or-backend-url> \
  --token "$CHOREO_ACCESS_TOKEN"
```

### Verified Live Production Matrix (Choreo IAM → Choreo API Gateway → Render → Vercel)

| Verification Layer | Checks Verified Live | Result |
| --- | --- | :---: |
| **Unit & Integration CI** | Backend `tsc`, **11/11** `node:test` (incl. RS256 JWKS, wrong `aud`/`iss`, comma/prefixed roles, zero-priv `403` + `hint`), Redocly OpenAPI 3.0.3 lint, Frontend `tsc` + ESLint + Vite build, Docker build (`USER 10001`) | ✅ **ALL GREEN** |
| **Layer 1 — Render Origin & Choreo IAM** | Live `/api/v1/health` (`authMode=oidc`, `oidcConfigured=true`), live `.well-known/openid-configuration` & `/oauth2/jwks` (`RS256`+`ES256`), **5/5** fail-closed smoke checks | ✅ **5/5 PASS** |
| **Layer 2 — Choreo API Gateway & CORS** | `OPTIONS` preflight returns **`204 No Content`** at Envoy edge with `Access-Control-Allow-Origin` & `Allow-Headers`; `GET`/`POST` preserve `X-RateLimit-*`, `Retry-After`, and `X-Request-Id` | ✅ **PASS** |
| **Layer 3 — Live 3-Role OIDC RBAC Matrix** | Verified live Choreo Cloud JWTs for **`viewer`** (`200`/`403`/`403`, `scope: self`), **`operator`** (`200`/`200`/`403`, `scope: self`), and **`admin`** (`200`/`200`/`200`, `scope: organization`) | ✅ **12/12 PASS** |
| **Layer 4 — Per-Subject Quota & Gateway Proof** | 12x concurrent burst as `viewer` → **10 × `200`** + **2 × `429 RATE_LIMITED`** (`Retry-After`, `X-RateLimit-Remaining: 0`), while `operator` remained isolated (`200`); **9/9** `verify-live.mjs` passed through Choreo Gateway | ✅ **9/9 PASS** |

---

## Repository Structure

```text
agentgate/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Bug report & feature request forms
│   ├── PULL_REQUEST_TEMPLATE.md    # Security & verification PR checklist
│   └── workflows/ci.yml            # Backend tests/OpenAPI, Frontend lint/build, Docker CI
├── backend/                        # Standalone Node 20 + Express + TypeScript Gateway
│   ├── scripts/verify-live.mjs     # Zero-dependency live production smoke verifier CLI
│   ├── src/
│   │   ├── app.ts                  # Pure createApp() Express factory (CORS, Helmet, routes)
│   │   ├── auth.ts                 # 6-point OIDC/JWKS gate, role normalization, demo boundary
│   │   ├── policy.ts               # Risk-tiered tool catalog, intent routing, RBAC + scopes
│   │   ├── rateLimiter.ts          # Per-subject sliding-window limiter with stale pruning
│   │   ├── audit.ts                # Identity-scoped audit ring buffer (self vs organization)
│   │   ├── config.ts               # Fail-closed environment loader
│   │   ├── types.ts                # Strict domain TypeScript interfaces
│   │   └── server.ts               # Entrypoint, posture banners, SIGINT/SIGTERM shutdown
│   ├── test/agentgate.test.ts      # 11-test integration & live RS256 JWKS test suite
│   ├── openapi.yaml                # Redocly-validated OpenAPI 3.0.3 contract
│   ├── Dockerfile                  # Multi-stage non-root (UID 10001) + HEALTHCHECK
│   └── README.md                   # Backend module & API reference
├── frontend/                       # Standalone React 19 + Vite Tactical Command HUD
│   ├── public/_redirects           # Static SPA fallback routing
│   ├── src/
│   │   ├── components/             # TacticalGlobe, PipelineVisualizer, IdentityPanel, etc.
│   │   └── utils/                  # Lazy choreoAuth.ts (ThunderID PKCE), jwt.ts, status.ts
│   └── README.md                   # Frontend HUD documentation
├── docs/
│   ├── ARCHITECTURE.md             # Deep-dive sequence diagrams, invariants & LLM swap-in
│   └── DEPLOYMENT.md               # Choreo IAM, Choreo API Gateway, Render & Vercel runbook
├── CHANGELOG.md                    # Keep a Changelog version history
├── CODE_OF_CONDUCT.md              # Contributor Covenant v2.1
├── CONTRIBUTING.md                 # Contributor guide & security PR rules
├── SECURITY.md                     # Fail-closed threat model & vulnerability reporting
└── LICENSE                         # MIT License
```

---

## Contributing, Security & License

- **Contributing**: See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- **Security Reporting**: Never open public issues for vulnerabilities—follow [`SECURITY.md`](SECURITY.md).
- **License**: Released under the **[MIT License](LICENSE)** © K. G. L. Sandanimne (`NimnaOfficial`).
