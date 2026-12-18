<div align="center">

# 🛡️ AgentGate

**Policy-Gated AI Agent Tool & Identity Gateway**

Every AI agent tool call is checked for identity, held to a quota, evaluated against risk-tiered policy, and audited *before* it can touch a downstream system.

[![CI](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml/badge.svg)](https://github.com/NimnaOfficial/agentgate/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-20%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0.3-6BA539?logo=openapiinitiative&logoColor=white)
![OIDC](https://img.shields.io/badge/Auth-OIDC%20%2F%20JWKS-8B5CF6)
![License](https://img.shields.io/badge/license-MIT-22D3EE)

</div>

---

## Why AgentGate

LLM agents are increasingly allowed to *act*: read logs, change configuration, revoke credentials. Handing an agent raw tool access is the same as handing it a root shell. AgentGate puts a deterministic, auditable security boundary between agent intent and system action.

| Platform pillar | How AgentGate demonstrates it |
| --- | --- |
| **Govern every AI agent & AI service** | Tools are registered with a risk tier (`LOW` / `MEDIUM` / `HIGH`). Agents never call tools directly. Every invocation is routed through `evaluatePolicy()` and executes only on `ALLOWED`. |
| **Govern & manage every API** | Versioned REST API, a complete **OpenAPI 3.0.3** contract ready for Choreo API Manager, per-subject sliding-window quotas (`429` + `X-RateLimit-*` / `Retry-After`), Helmet security headers, `X-Request-Id` tracing, and consistent JSON error envelopes. |
| **Connect agents with systems & data** | Intent resolution (prompt → tool + target service) is separate from execution (`get_service_health`, `query_incident_logs`, `revoke_api_key`). You can swap the regex router for LLM function calling without weakening the gate. |
| **Secure every identity** | Zero-trust **OIDC/JWKS** JWT verification (`jose`) for Choreo IAM / Asgardeo. Fails closed (`500`/`401`), enforces role + scope (`403`), and isolates audit logs by identity (`admin` sees the org; everyone else sees only their own `sub`). |

## Architecture

```mermaid
flowchart LR
    subgraph Client["Operator / AI Agent"]
        UI["React SOC Console"]
        AG["LLM Agent Runtime"]
    end

    IDP["Choreo IAM / Asgardeo (OIDC Provider)"]
    GW["Choreo API Gateway (OpenAPI 3.0.3 + Quotas)"]

    subgraph AgentGate["AgentGate Policy Engine (Express + TypeScript)"]
        direction TB
        TR["Request Tracing (X-Request-Id)"]
        AUTH["OIDC / JWKS Auth Gate"]
        RL["Per-Subject Sliding-Window Limiter"]
        POL["RBAC + OAuth2 Scope Policy (Risk-Tiered)"]
        EXEC["Tool Router & Executor"]
        AUD[("Identity-Scoped Audit Log")]
        TR --> AUTH --> RL --> POL --> EXEC
        AUTH -. "401 / 500" .-> AUD
        RL -. "429" .-> AUD
        POL -. "403" .-> AUD
        EXEC -- "200" --> AUD
    end

    subgraph Downstream["Downstream Systems"]
        S1["get_service_health · LOW"]
        S2["query_incident_logs · MEDIUM"]
        S3["revoke_api_key · HIGH"]
    end

    UI -- "1. Sign in" --> IDP
    IDP -- "2. Access JWT" --> UI
    UI -- "3. Bearer JWT" --> GW
    AG -- "Bearer JWT" --> GW
    GW --> TR
    AUTH -. "JWKS fetch + cache" .-> IDP
    EXEC --> S1 & S2 & S3
```

**Evaluation order matters.** Authentication runs first, so anonymous traffic never consumes a subject quota. The quota runs next, so a throttled caller can't probe policy. Policy runs last, so execution only happens on an explicit `ALLOWED`. Every terminal outcome writes an audit record.

## Policy & Security Matrix

| Tool | Risk | Required scope | Allowed roles | `viewer` | `operator` | `admin` |
| --- | --- | --- | --- | :---: | :---: | :---: |
| `get_service_health` | 🟢 LOW | `agent:read` | viewer, operator, admin | ✅ 200 | ✅ 200 | ✅ 200 |
| `query_incident_logs` | 🟠 MEDIUM | `logs:read` | operator, admin | ⛔ 403 | ✅ 200 | ✅ 200 |
| `revoke_api_key` | 🔴 HIGH | `admin:revoke` | admin | ⛔ 403 | ⛔ 403 | ✅ 200 |

A call is allowed when the caller holds **either** the required scope **or** one of the allowed roles. Roles are read from the `roles`, `groups`, `role`, or `realm_access.roles` claims. Asgardeo-style prefixes such as `Application/admin` are normalized. A verified token with no recognized role and no matching scope gets **zero privileges**.

| Condition | Status | Error code |
| --- | :---: | --- |
| Missing / empty Bearer token | `401` | `UNAUTHENTICATED` |
| Bad signature, expired, wrong `iss` / `aud`, malformed JWT | `401` | `INVALID_TOKEN` |
| `AUTH_MODE=oidc` without a valid `OIDC_JWKS_URI` | `500` | `OIDC_NOT_CONFIGURED` |
| Invalid body, unknown tool, prompt > 1000 chars, bad JSON | `400` | `BAD_REQUEST` / `INVALID_JSON` |
| Role & scope insufficient for tool risk tier | `403` | `POLICY_DENIED` |
| Subject quota exceeded | `429` | `RATE_LIMITED` |
| Unknown route | `404` | `NOT_FOUND` |

See [SECURITY.md](SECURITY.md) for the full list of fail-closed guarantees.

## API Surface

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Liveness, `authMode`, `oidcConfigured`, rate-limit config |
| `GET` | `/api/v1/policies` | Public | Live tool registry, risk tiers, roles, scopes, known services |
| `POST` | `/api/v1/agent/execute` | Bearer JWT | Policy-gated tool execution |
| `GET` | `/api/v1/audit?status=&limit=` | Bearer JWT | Identity-scoped audit events |

Full contract: [`backend/openapi.yaml`](backend/openapi.yaml).

## Repository Layout

```text
agentgate/
├── backend/                  # Express + TypeScript gateway (deployable on its own)
│   ├── src/
│   │   ├── app.ts            # createApp() — Express app factory (testable, no port binding)
│   │   ├── server.ts         # Process entrypoint, startup posture logs, graceful shutdown
│   │   ├── auth.ts           # OIDC/JWKS verification, demo-mode boundary, claim mapping
│   │   ├── policy.ts         # Tool registry, intent routing, RBAC + scope evaluation
│   │   ├── rateLimiter.ts    # Per-subject sliding-window limiter
│   │   ├── audit.ts          # Ring-buffer audit store with identity scoping
│   │   ├── config.ts         # Env parsing with fail-closed defaults
│   │   └── types.ts
│   ├── test/agentgate.test.ts  # node:test integration suite (incl. real RS256 JWKS)
│   ├── openapi.yaml
│   └── Dockerfile            # Multi-stage, non-root, HEALTHCHECK
├── frontend/                 # React 19 + Vite SOC console (deployable on its own)
├── .github/workflows/ci.yml
├── SECURITY.md
└── LICENSE
```

## Local Quickstart

**Prerequisites:** Node.js 20+ and npm.

```bash
git clone https://github.com/NimnaOfficial/agentgate.git
cd agentgate
```

**1. Backend (demo mode for local evaluation)**

```bash
cd backend
npm ci
cp .env.example .env        # sets AUTH_MODE=demo for local testing
npm run dev                 # http://localhost:8080
```

**2. Frontend**

```bash
cd frontend
npm ci
npm run dev                 # http://localhost:5173
```

**3. Tests, typecheck & builds**

```bash
cd backend && npm run typecheck && npm test && npm run build
cd ../frontend && npm run lint && npm run build
# or, from the repo root:
npm run verify
```

> [!WARNING]
> `AUTH_MODE=demo` turns on the `X-Demo-Role` header for local testing only. The server logs a notice, `/api/v1/health` reports `"authMode":"demo"`, and the console shows a **DEMO MODE ACTIVE** ribbon. Never deploy in demo mode.

## Choreo Cloud & OIDC Deployment Guide

### 1. Deploy the backend as a Service component

| Setting | Value |
| --- | --- |
| Component type | Service (Dockerfile build) |
| Build context | `backend/` |
| Dockerfile | `backend/Dockerfile` |
| Container port | `8080` |
| OpenAPI | `backend/openapi.yaml` |
| Health check | `GET /api/v1/health` |

### 2. Configure environment variables

| Variable | Required | Example |
| --- | :---: | --- |
| `AUTH_MODE` | ✅ | `oidc` |
| `OIDC_JWKS_URI` | ✅ | `https://api.asgardeo.io/t/<org>/oauth2/jwks` |
| `OIDC_ISSUER` | Recommended | `https://api.asgardeo.io/t/<org>/oauth2/token` |
| `OIDC_AUDIENCE` | Recommended | `<your-oauth-client-id>` |
| `ALLOWED_ORIGINS` | ✅ | `https://<your-console>.choreoapps.dev` |
| `RATE_LIMIT_MAX` | Optional | `10` |
| `RATE_LIMIT_WINDOW_MS` | Optional | `60000` |
| `AUDIT_BUFFER_SIZE` | Optional | `200` |
| `TRUST_PROXY` | Optional | `true` behind the Choreo gateway |

### 3. Identity provider (Choreo IAM / Asgardeo)

1. Create an application (SPA or M2M) and note the **client ID**. Use it as `OIDC_AUDIENCE`.
2. Define the scopes `agent:read`, `logs:read`, `admin:revoke`, and/or the roles `viewer`, `operator`, `admin`. Add them to the access token (`scope`, `roles`, or `groups` claim).
3. Copy the tenant's JWKS and issuer endpoints into `OIDC_JWKS_URI` / `OIDC_ISSUER`.

### 4. Deploy the frontend as a Web Application component

Build context `frontend/`, build command `npm ci && npm run build`, output directory `dist/`. Set `VITE_API_BASE_URL` to the backend's public URL **at build time**.

### 5. Confirm the security posture

```bash
curl -s https://<backend-url>/api/v1/health
# → "authMode":"oidc","oidcConfigured":true
```

## Verification Scenarios

Run these against a local backend started with `AUTH_MODE=demo` (`RATE_LIMIT_MAX=10`):

```bash
BASE=http://localhost:8080

# Health & policy registry → 200
curl -i $BASE/api/v1/health
curl -s $BASE/api/v1/policies

# Zero-trust gate: no credentials → 401
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Revoke auth-gateway API key"}'

# Privilege escalation: viewer → high-risk tool → 403
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" -H "X-Demo-Role: viewer" \
  -d '{"prompt":"Revoke auth-gateway API key","requestedTool":"revoke_api_key"}'

# Authorized execution: admin → 200
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" -H "X-Demo-Role: admin" \
  -d '{"prompt":"Revoke auth-gateway API key","requestedTool":"revoke_api_key"}'

# Quota protection: 12 rapid calls → final responses 429 with Retry-After
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $BASE/api/v1/agent/execute \
    -H "Content-Type: application/json" -H "X-Demo-Role: operator" \
    -d '{"prompt":"Check edge-proxy service health"}'
done

# Audit isolation: viewer → scope "self"; admin → scope "organization"
curl -s $BASE/api/v1/audit -H "X-Demo-Role: viewer"
curl -s $BASE/api/v1/audit -H "X-Demo-Role: admin"

# Input validation: empty prompt → 400
curl -i -X POST $BASE/api/v1/agent/execute \
  -H "Content-Type: application/json" -H "X-Demo-Role: admin" -d '{"prompt":""}'
```

In production (`AUTH_MODE=oidc`), replace `-H "X-Demo-Role: ..."` with `-H "Authorization: Bearer $TOKEN"`.

## Production Notes

- The rate limiter and audit store are in-memory and per-instance by design, which keeps the reference implementation simple. For horizontal scaling, back them with Redis and a durable log sink (for example, Choreo Observability or OpenTelemetry).
- `resolveToolFromPrompt()` is a deterministic intent router. Replacing it with LLM function calling only changes *which tool is requested*. The policy gate still decides *whether it runs*.

## License

[MIT](LICENSE) © K. G. L. Sandanimne / NimnaOfficial
