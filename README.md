<div align="center">

# 🛡️ AgentGate

**Policy-Gated AI Agent Tool & Identity Gateway**

*Zero-trust identity verification, sliding-window quota protection, deterministic risk-tiered RBAC + OAuth2 scope enforcement, and a real-time Tactical Command HUD for governed AI agent actions.*

[![CI](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml/badge.svg)](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-20%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=openapiinitiative&logoColor=white)
![OIDC](https://img.shields.io/badge/Auth-OIDC%20%2F%20JWKS-22D3EE)
![License](https://img.shields.io/badge/license-MIT-8B5CF6)

[Architecture](docs/ARCHITECTURE.md) · [OpenAPI Contract](backend/openapi.yaml) · [Security Policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

</div>

---

## Why AgentGate

AI agents are moving rapidly from answering questions to **executing actions**—reading production logs, inspecting infrastructure, and revoking API credentials. Giving an LLM direct access to internal tools without a deterministic identity and policy boundary is equivalent to handing an autonomous process root credentials.

**AgentGate** sits between AI agent intent and downstream systems as a strict, auditable, fail-closed security gateway aligned with modern cloud-native platform pillars:

| Platform Pillar | How AgentGate Implements It |
| --- | --- |
| **Govern every AI agent & AI service** | Every tool is registered in an explicit risk-tiered catalog (`LOW` / `MEDIUM` / `HIGH`). Agents never invoke raw downstream handlers directly—execution only occurs after `evaluatePolicy()` returns `ALLOWED`. |
| **Govern & manage every API** | Versioned REST API (`/api/v1/*`), Redocly-validated **OpenAPI 3.0.3** contract ready for Choreo API Manager import, per-subject sliding-window quotas (`429` + `X-RateLimit-*` / `Retry-After`), Helmet security headers, `X-Request-Id` tracing, and strict JSON error envelopes. |
| **Connect agents with systems & data** | Clean separation between intent resolution (`prompt` → `tool` + `targetService`) and downstream tool adapters (`get_service_health`, `query_incident_logs`, `revoke_api_key`). Swap in any LLM function-calling runtime without weakening the policy gate. |
| **Secure every identity** | Cryptographic **OIDC / JWKS** JWT validation (`jose`) built for Choreo IAM / Asgardeo (`Application/*` & `Internal/*` role normalization), failing closed (`500`/`401`), enforcing zero-privilege defaults (`403`), and isolating audit logs by verified subject (`admin` sees org-wide; non-admins see strictly their own `sub`). |

---

## Tactical Command HUD Highlights

The `frontend/` console is built as a high-density, aerospace-inspired **Tactical Security Operations HUD**:

- **Interactive 3D Orbital Policy Core**: Real-time HTML5 `<canvas>` dot-matrix sphere with drag-to-orbit inertia, calibrated compass rings, glowing telemetry clusters, live plotted service nodes (`CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, `AUTH-GATEWAY`), animated orbital trajectories, and verdict-reactive shockwaves & laser spikes (`200` emerald, `401` amber, `403` crimson, `429` violet).
- **One-Click Security Lifecycle & Hands-Free Auto-Tour**: Replay *Zero-Trust Gate (`401`)*, *PrivEsc Block (`403`)*, *Admin Execute (`200`)*, and *Quota Burst (`429`)* individually or run all four sequentially via **`▶ RUN FULL TOUR`**.
- **Caller Identity Dossier & Full OIDC JWT Inspector**: Switch between the local opt-in role simulator (`Anonymous` / `Viewer` / `Operator` / `Admin`) and live **OIDC Bearer JWT** mode—complete with `[LOAD SAMPLE JWT]`, decoded Header & Payload tabs, role/scope claim pills, and a live ticking expiration countdown (`VALID` / `EXPIRED`).
- **Live Telemetry & Analytics**:
  - Real-time KPI strip with live ticking **Subject Quota** reset countdown (`Window resets in Xs`).
  - `[A]` **Live Policy Registry** hydrated directly from `GET /api/v1/policies` with per-identity outcome predictions and `EXEC ▶` triggers.
  - `[B]` **Evaluation Latency Waveform** (live SVG curve + `P95` latency).
  - `[C]` **Decision Telemetry** (`PAYLOAD JSON` | `HEADERS` | live auto-generated `CURL` command + one-click Copy).
  - `[E]` **Decision Density Matrix** (radial-glow Tool × HTTP Verdict heatmap).
  - `[F]` **Identity-Scoped Forensic Audit Log** (status filter pills, search, expandable forensic details with `auditId`/`requestId`, Refresh, Copy JSON, and Export JSON).
- **Power-User Ergonomics**: Press `Ctrl+Enter` (`⌘+Enter` on macOS) inside the Command Deck prompt to execute immediately.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Operator / AI Agent"]
        UI["React 19 Tactical HUD"]
        AG["LLM Agent Runtime"]
    end

    IDP["Choreo IAM / Asgardeo (OIDC Provider)"]
    GW["Choreo API Gateway (OpenAPI 3.0.3 + Edge Policies)"]

    subgraph AgentGate["AgentGate Gateway (Node 20 · Express · TypeScript)"]
        direction TB
        TR["Request Tracing (X-Request-Id + hrtime)"]
        AUTH["OIDC / JWKS Auth Gate (Fail-Closed)"]
        RL["Per-Subject Sliding-Window Limiter"]
        POL["RBAC + OAuth2 Scope Policy Engine"]
        EXEC["Tool Router & Downstream Adapters"]
        AUD[("Identity-Scoped Audit Ring Buffer")]
        TR --> AUTH --> RL --> POL --> EXEC
        AUTH -. "401 / 500" .-> AUD
        RL -. "429" .-> AUD
        POL -. "403" .-> AUD
        EXEC -- "200" --> AUD
    end

    subgraph Downstream["Governed Target Tools"]
        S1["get_service_health · LOW"]
        S2["query_incident_logs · MEDIUM"]
        S3["revoke_api_key · HIGH"]
    end

    UI -- "1. Authenticate" --> IDP
    IDP -- "2. Signed RS256 JWT" --> UI
    UI -- "3. Bearer JWT" --> GW
    AG -- "Bearer JWT" --> GW
    GW --> TR
    AUTH -. "Remote JWKS Verify" .-> IDP
    EXEC --> S1 & S2 & S3
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete request sequence diagram, fail-closed invariants, and LLM function-calling extension guide.

---

## Policy & Security Matrix

| Tool | Risk Tier | Required Scope | Allowed Roles | `viewer` | `operator` | `admin` |
| --- | :---: | --- | --- | :---: | :---: | :---: |
| `get_service_health` | 🟢 LOW | `agent:read` | `viewer`, `operator`, `admin` | ✅ 200 | ✅ 200 | ✅ 200 |
| `query_incident_logs` | 🟠 MEDIUM | `logs:read` | `operator`, `admin` | ⛔ 403 | ✅ 200 | ✅ 200 |
| `revoke_api_key` | 🔴 HIGH | `admin:revoke` | `admin` | ⛔ 403 | ⛔ 403 | ✅ 200 |

- **Authorization Rule**: Allowed when the verified identity holds **either** `requiredScope` **or** an `allowedRoles` match.
- **Role Claim Normalization**: Reads `roles`, `groups`, `role`, and `realm_access.roles`, normalizing WSO2 Asgardeo prefixes (`Application/admin` → `admin`, `Internal/operator` → `operator`).
- **Zero-Privilege Default**: A valid JWT with no recognized role and no matching scope receives **no implicit privileges** and is denied (`403`).

| Gateway Condition | HTTP Status | Error Code |
| --- | :---: | --- |
| Missing or empty Bearer token | `401` | `UNAUTHENTICATED` |
| Invalid signature, expired token, wrong `iss` / `aud`, or malformed JWT | `401` | `INVALID_TOKEN` |
| `AUTH_MODE=oidc` without a valid `OIDC_JWKS_URI` | `500` | `OIDC_NOT_CONFIGURED` |
| Invalid body, unknown `requestedTool`, invalid `targetService`, malformed JSON | `400` | `BAD_REQUEST` / `INVALID_JSON` |
| Insufficient role and scope for requested tool | `403` | `POLICY_DENIED` |
| Subject sliding-window quota exceeded | `429` | `RATE_LIMITED` |
| Unknown route | `404` | `NOT_FOUND` |

Full threat model & disclosure policy: [SECURITY.md](SECURITY.md).

---

## API Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | :---: | --- |
| `GET` | `/api/v1/health` | Public | Liveness, active `authMode`, `oidcConfigured`, and rate-limit settings |
| `GET` | `/api/v1/policies` | Public | Authoritative live tool registry, risk levels, roles, scopes, and known services |
| `POST` | `/api/v1/agent/execute` | Bearer JWT | Policy-gated AI tool execution with rate-limit headers & tracing |
| `GET` | `/api/v1/audit` | Bearer JWT | Identity-scoped audit feed (`?status=&limit=`) |

Full OpenAPI 3.0.3 contract: [`backend/openapi.yaml`](backend/openapi.yaml).

---

## Local Quickstart

**Prerequisites:** Node.js `20+` and npm `10+`.

```bash
git clone https://github.com/NimnaOfficial/agentgate.git
cd agentgate
```

### 1. Start the Backend (Local Demo Mode)

```bash
cd backend
npm ci
cp .env.example .env    # configures AUTH_MODE=demo for local testing
npm run dev             # http://localhost:8080
```

### 2. Start the Frontend Tactical HUD

```bash
cd frontend
npm ci
npm run dev             # http://localhost:5173
```

### 3. Run the Full Verification Suite

```bash
# From the repository root:
npm run verify
```

`npm run verify` runs backend + frontend TypeScript checks, all 11 backend integration tests (including live RS256 JWKS verification), frontend ESLint, backend `tsc` build, and frontend production Vite build.

> [!WARNING]
> `AUTH_MODE=demo` enables the opt-in `X-Demo-Role` header **strictly for local evaluation**. The server logs a startup notice, `GET /api/v1/health` reports `"authMode":"demo"`, and the console displays a persistent **DEMO MODE ACTIVE** banner. Always deploy with `AUTH_MODE=oidc`.

---

## Choreo Cloud & ThunderID OIDC Setup

AgentGate integrates natively with **Choreo IAM (ThunderID OIDC)** using **PKCE (S256)** in the browser (`@thunderid/browser`, lazy-loaded into an async chunk) and **6-point cryptographic JWT verification** on the backend (`jose` remote JWKS + explicit asymmetric algorithms `RS256`/`ES256`/`PS256` + `iss` + `aud` + `exp`/`nbf` + non-empty `sub`).

### 1. Configure Choreo IAM (`@hyperii` / `hyperii-gateway`)

1. **Register the SPA Application**: In Choreo Cloud IAM, create a React/SPA application and record the **Client ID** and **Issuer URL** (e.g. `https://<env>-iam.dp1.us.cloud.choreolabs.io`).
2. **Add Authorized Redirect & Post-Logout URIs**:
   - Local development: `http://localhost:5173`
   - Production: `https://<your-deployed-frontend-url>` (update after deploying the frontend)
3. **Expose Access Token Attributes**: Under the application's **Token / Attributes** settings, include **`email`** and **`roles`** in the **Access Token** so AgentGate's backend receives them directly inside the verified JWT.
4. **Create Roles & Test Users**: Create `viewer`, `operator`, and `admin` roles and assign them to test accounts (AgentGate normalizes JSON arrays, comma/space-separated strings, and `Application/*` / `Internal/*` prefixes).
5. **Deploy IAM to Development** and confirm `<OIDC_ISSUER>/.well-known/openid-configuration` and `<OIDC_ISSUER>/oauth2/jwks` return `200 OK`.

### 2. Backend Service Component (`backend/`)

| Field | Configuration |
| --- | --- |
| Component Type | Service (Dockerfile build) |
| Build Context | `backend/` |
| Dockerfile | `backend/Dockerfile` (multi-stage Node 20 Alpine, non-root `node` user, native `HEALTHCHECK`) |
| Container Port | `8080` |
| OpenAPI Spec | `backend/openapi.yaml` |
| Health Probe | `GET /api/v1/health` |

| Environment Variable | Required | Example |
| --- | :---: | --- |
| `AUTH_MODE` | ✅ | `oidc` |
| `OIDC_ISSUER` | ✅ | `https://<env>-iam.dp1.us.cloud.choreolabs.io` |
| `OIDC_JWKS_URI` | ✅ | `https://<env>-iam.dp1.us.cloud.choreolabs.io/oauth2/jwks` |
| `OIDC_AUDIENCE` | ✅ | `<choreo-client-id>` (prevents cross-app token reuse) |
| `ALLOWED_ORIGINS` | ✅ | `https://<your-console>.choreoapps.dev,http://localhost:5173` |
| `RATE_LIMIT_MAX` | Optional | `10` |
| `RATE_LIMIT_WINDOW_MS` | Optional | `60000` |
| `AUDIT_BUFFER_SIZE` | Optional | `200` |
| `TRUST_PROXY` | Recommended | `true` |

### 3. Frontend Web App Component (`frontend/`)

- **Build Context**: `frontend/`
- **Build Command**: `npm ci && npm run build`
- **Output Directory**: `dist/`
- **Build-Time Environment Variables**:
  - `VITE_API_BASE_URL=https://<your-choreo-backend-url>`
  - `VITE_CHOREO_IAM_BASE_URL=https://<env>-iam.dp1.us.cloud.choreolabs.io`
  - `VITE_CHOREO_CLIENT_ID=<choreo-client-id>`
  - `VITE_CHOREO_REDIRECT_URI=https://<your-deployed-frontend-url>` *(optional — defaults to `window.location.origin`)*

### 4. Smoke-Test Any Local or Deployed Gateway

```bash
# Unauthenticated & fail-closed security check
node backend/scripts/verify-live.mjs --base-url https://<your-choreo-backend-url>

# Full authenticated policy + audit check with a live Choreo access JWT
node backend/scripts/verify-live.mjs \
  --base-url https://<your-choreo-backend-url> \
  --token "$CHOREO_ACCESS_TOKEN"
```

---

## Verification Scenarios (`curl`)

```bash
BASE=http://localhost:8080

# 1. Health & live policy registry → 200
curl -i $BASE/api/v1/health
curl -s $BASE/api/v1/policies

# 2. Zero-trust gate: unauthenticated → 401
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Revoke auth-gateway API key"}'

# 3. Privilege escalation block: viewer → revoke_api_key → 403
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" -H "X-Demo-Role: viewer" \
  -d '{"prompt":"Revoke auth-gateway API key","requestedTool":"revoke_api_key"}'

# 4. Authorized execution: admin → revoke_api_key → 200
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" -H "X-Demo-Role: admin" \
  -d '{"prompt":"Revoke auth-gateway API key","requestedTool":"revoke_api_key"}'

# 5. Quota protection: burst > RATE_LIMIT_MAX → 429 + Retry-After
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $BASE/api/v1/agent/execute \
    -H "Content-Type: application/json" -H "X-Demo-Role: operator" \
    -d '{"prompt":"Check edge-proxy service health"}'
done

# 6. Audit isolation: viewer (self) vs admin (organization) → 200
curl -s $BASE/api/v1/audit -H "X-Demo-Role: viewer"
curl -s $BASE/api/v1/audit -H "X-Demo-Role: admin"
```

---

## Repository Structure

```text
agentgate/
├── .github/
│   ├── ISSUE_TEMPLATE/       # Bug report & feature request forms
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/ci.yml      # Backend tests/build, frontend lint/build, Docker build
├── backend/                  # Standalone deployable Node 20 + Express + TypeScript API
│   ├── src/                  # Modular gateway (app, auth, policy, rateLimiter, audit, config)
│   ├── test/                 # node:test integration + live RS256 JWKS suite
│   ├── openapi.yaml          # Validated OpenAPI 3.0.3 contract
│   └── Dockerfile            # Multi-stage non-root image with HEALTHCHECK
├── frontend/                 # Standalone deployable React 19 + Vite Tactical HUD
│   └── src/components/       # TacticalGlobe, LatencyWaveform, DecisionMatrix, SOC panels
├── docs/ARCHITECTURE.md      # Deep-dive technical architecture & Choreo pillar mapping
├── CHANGELOG.md              # Semantic version history
├── CODE_OF_CONDUCT.md        # Contributor Covenant v2.1
├── CONTRIBUTING.md           # Contributor workflow & security PR standards
├── SECURITY.md               # Fail-closed guarantees & vulnerability disclosure
└── LICENSE                   # MIT License
```

---

## Contributing & License

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.

Released under the [MIT License](LICENSE) © K. G. L. Sandanimne (`NimnaOfficial`).
