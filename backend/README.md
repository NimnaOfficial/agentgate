# AgentGate Backend Gateway (`backend/`)

Standalone **Node.js 20 + TypeScript (Strict ESM) + Express** policy-gated API & OIDC/JWKS identity gateway.

---

## Module Architecture

| File | Responsibility |
| --- | --- |
| [`src/app.ts`](src/app.ts) | Pure `createApp(overrides?)` Express factory (Helmet, CORS with `exposedHeaders`, `X-Request-Id` tracing, JSON error traps, routes, 404/500 JSON handlers) |
| [`src/auth.ts`](src/auth.ts) | 6-point OIDC/JWKS JWT verifier (`jose`), explicit asymmetric algorithm allow-list, role/scope normalization, and opt-in local `demo` boundary |
| [`src/policy.ts`](src/policy.ts) | Authoritative `TOOL_POLICIES` catalog (`LOW`/`MEDIUM`/`HIGH`), deterministic intent router, `evaluatePolicy()` + `403` diagnostic hint, and `executeTool()` |
| [`src/rateLimiter.ts`](src/rateLimiter.ts) | Per-subject sliding-window rate limiter with stale-bucket pruning and `X-RateLimit-*` / `Retry-After` calculations |
| [`src/audit.ts`](src/audit.ts) | Bounded ring-buffer `AuditStore` enforcing `organization` (admin) vs `self` (non-admin) visibility |
| [`src/config.ts`](src/config.ts) | Environment variable parser defaulting fail-closed to `AUTH_MODE=oidc` |
| [`src/types.ts`](src/types.ts) | Shared TypeScript interfaces |
| [`src/server.ts`](src/server.ts) | Process entrypoint with startup security notices and graceful `SIGINT`/`SIGTERM` shutdown |
| [`openapi.yaml`](openapi.yaml) | Redocly-validated OpenAPI 3.0.3 contract ready for Choreo API Management |
| [`Dockerfile`](Dockerfile) | Multi-stage Node 20 Alpine runtime with numeric non-root `USER 10001` and `/api/v1/health` `HEALTHCHECK` |
| [`scripts/verify-live.mjs`](scripts/verify-live.mjs) | Zero-dependency live smoke verifier CLI (`--base-url`, `--token`, `--demo-role`) |
| [`test/agentgate.test.ts`](test/agentgate.test.ts) | 11-test integration + live ephemeral RS256 JWKS verification suite |

---

## Scripts

```bash
npm ci                 # install dependencies
cp .env.example .env   # local demo config (or set AUTH_MODE=oidc + Choreo IAM vars)
npm run dev            # hot-reload dev server (http://localhost:8080)
npm run typecheck      # tsc --noEmit
npm test               # 11 integration + live RS256 JWKS tests
npm run build          # compile ESM output to dist/
npm start              # run production dist/server.js
```

### Validate OpenAPI Contract

```bash
npx --yes @redocly/cli@latest lint openapi.yaml --format=stylish
```

### Live Smoke Verification

```bash
# Unauthenticated fail-closed check (5 checks)
node scripts/verify-live.mjs --base-url http://localhost:8080

# Authenticated policy + audit check (9 checks)
node scripts/verify-live.mjs --base-url http://localhost:8080 --token "$ACCESS_TOKEN"
```
