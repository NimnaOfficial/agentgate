# AgentGate — Technical Architecture

This document provides the deep-dive engineering architecture of **AgentGate**, covering its 6-stage request pipeline, 6-point OIDC JWT verification, defense-in-depth cloud topology, LLM function-calling extensibility, and production scaling blueprint.

---

## 1. End-to-End Request Lifecycle

Every protected call to `POST /api/v1/agent/execute` traverses a deterministic 6-stage pipeline. Stage ordering is a strict security invariant:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Agent / Tactical HUD
    participant Edge as Choreo API Gateway (Envoy)
    participant Trace as X-Request-Id + hrtime
    participant Auth as 6-Point OIDC / JWKS Gate
    participant Val as Schema Validator
    participant Quota as Sliding-Window Limiter
    participant Policy as RBAC + Scope Engine
    participant Tool as Downstream Tool
    participant Audit as Audit Ring Buffer

    Client->>Edge: POST /api/v1/agent/execute (Bearer JWT)
    Edge->>Trace: CORS validated · Proxy with Authorization header
    Trace->>Auth: Attach X-Request-Id & monotonic hrtime start
    alt Missing / Invalid JWT (or unconfigured JWKS)
        Auth->>Audit: Record 401 / 500 DENIED (tool: auth_gate)
        Auth-->>Client: 401 UNAUTHENTICATED / INVALID_TOKEN (or 500 fail-closed)
    else Verified Identity (sub, email, roles, scopes)
        Auth->>Val: Attach req.identity
        alt Invalid JSON / empty prompt / unknown tool / bad targetService
            Val-->>Client: 400 BAD_REQUEST / INVALID_JSON
        else Validated Request
            Val->>Quota: check(identity.sub)
            alt Subject Quota Exceeded (10 req / 60s)
                Quota->>Audit: Record 429 RATE_LIMITED
                Quota-->>Client: 429 + Retry-After + X-RateLimit-Remaining: 0
            else Within Quota
                Quota->>Policy: evaluatePolicy(identity, requestedTool)
                alt Role & Scope Missing
                    Policy->>Audit: Record 403 DENIED
                    Policy-->>Client: 403 POLICY_DENIED (+ diagnostic hint if roles=[])
                else Policy Allowed
                    Policy->>Tool: executeTool(tool, targetService, identity.sub)
                    Tool->>Audit: Record 200 ALLOWED
                    Tool-->>Client: 200 + result + auditId + X-RateLimit-* + latencyMs
                end
            end
        end
    end
```

### Security Ordering Invariants
1. **Authentication before Quota**: Unauthenticated internet traffic cannot exhaust a legitimate caller's per-subject rate limit.
2. **Schema Validation before Quota & Policy**: Unknown tools (e.g., `"drop_database"`), malformed JSON, oversized prompts (`> 1000` chars), or unsafe `targetService` names are rejected immediately (`400`)—never silently falling back to a default tool.
3. **Quota before Policy**: High-volume probing is cut off (`429`) before policy evaluation or downstream execution.
4. **Policy before Execution**: Downstream tool handlers are unreachable unless `evaluatePolicy()` explicitly returns `allowed: true`.
5. **Audit on Every Security Boundary**: `401`, `500` (fail-closed), `429`, `403`, and `200` outcomes all persist immutable audit entries correlated by `requestId` and 2-decimal `hrtime` latency.

---

## 2. 6-Point OIDC / JWKS Cryptographic Verification (`backend/src/auth.ts`)

| # | Check | Implementation Detail |
| :---: | --- | --- |
| 1 | **Cryptographic Signature** | Verified via `jose` `createRemoteJWKSet(new URL(config.oidcJwksUri))` with automatic keyset caching & rotation |
| 2 | **Asymmetric Algorithm Allow-List** | Explicitly restricted to `["RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "PS256"]`—blocking `alg=none` and symmetric `HS*` downgrade attacks while supporting Choreo IAM's live `RS256` and `ES256` keys |
| 3 | **Structural Validity & Mandatory `sub`** | Requires a non-empty string `sub` claim (`401 INVALID_TOKEN` if missing/blank) |
| 4 | **Expiration & Not-Before (`exp` / `nbf`)** | Enforced with a tight `clockTolerance: 5` seconds |
| 5 | **Issuer Pinning (`iss`)** | Must exactly match `OIDC_ISSUER` (no trailing-slash drift) |
| 6 | **Audience Pinning (`aud`)** | Must match `OIDC_AUDIENCE` (your Choreo IAM Client ID), preventing cross-app token reuse within the same IAM tenant |

### Role & Scope Normalization
- **Role Sources**: Extracts from `roles`, `groups`, `role`, and `realm_access.roles`.
- **Format Support**: Handles JSON arrays (`["admin"]`), comma/space-separated strings (`"viewer, operator"`), and WSO2 Asgardeo / Choreo group prefixes (`"Application/admin"`, `"Internal/operator"`).
- **Zero-Privilege Default**: If a verified OIDC token carries no recognized roles and no matching tool scopes, AgentGate assigns `roles: []` (never silently escalating to `viewer`) and returns `403 POLICY_DENIED` with a diagnostic `hint` guiding operators to expose `roles` in Choreo IAM Access Token attributes.

---

## 3. Frontend Browser PKCE Architecture (`frontend/src/utils/choreoAuth.ts`)

- **Dynamic Code-Splitting**: `@thunderid/browser` (`1.34.0`) is imported lazily via `await import("@thunderid/browser")`, keeping the main Tactical HUD bundle lean (`~95 kB` gzip) and deferring the SDK chunk (`~79 kB` gzip) until sign-in or callback handling.
- **Explicit Discovery Wiring**: Sets `endpoints.wellKnown = "${baseUrl}/.well-known/openid-configuration"`, `enablePKCE: true` (`S256`), `scopes: ["openid", "profile", "email", "roles"]`, `storage: "sessionStorage"`, and `sendCookiesInRequests: false`.
- **React 19 StrictMode Safety**: `completeChoreoCallbackOrRestore()` memoizes its in-flight exchange promise at module scope so React StrictMode double-effects never invoke `client.signIn({ callOnlyOnRedirect: true })` twice concurrently (preventing URL code stripping races and redirect loops).
- **Callback Hygiene & Screen-Share Safety**: Strips `?code=&state=` via `window.history.replaceState` immediately after exchange and auto-masks the raw Bearer JWT inside `IdentityPanel.tsx` (`[MASKED FOR SCREEN SAFETY]`) while keeping decoded claims visible.

---

## 4. Backend Module Boundaries (`backend/src/`)

| Module | Responsibility |
| --- | --- |
| `config.ts` | Parses and validates environment variables; fails closed to `AUTH_MODE=oidc` on missing or unrecognized values. |
| `types.ts` | Strict TypeScript domain contracts (`Identity`, `ToolPolicy`, `AuditEvent`, `RateLimitResult`, `AppConfig`). |
| `auth.ts` | 6-point OIDC/JWKS middleware, claim normalization, `gatewayLatencyMs` (`hrtime`), and opt-in `demo` boundary. |
| `policy.ts` | Authoritative `TOOL_POLICIES`, `KNOWN_SERVICES`, deterministic intent router, `evaluatePolicy()`, and `executeTool()`. |
| `rateLimiter.ts` | `SlidingWindowRateLimiter` keyed by `identity.sub` with periodic stale-bucket pruning and `X-RateLimit-*` metadata. |
| `audit.ts` | Bounded `AuditStore` ring buffer enforcing `organization` visibility for `admin` and `self` isolation for non-admins. |
| `app.ts` | Pure `createApp(overrides?)` Express factory (no port binding) enabling isolated integration testing, Helmet, CORS with `exposedHeaders`, JSON syntax error trap, JSON `404`, and non-leaking global `500` handler. |
| `server.ts` | Process entrypoint loading `dotenv/config`, logging active posture banners, binding `0.0.0.0:PORT`, and handling `SIGINT`/`SIGTERM`. |

---

## 5. Swapping In an LLM Function-Calling Runtime

AgentGate intentionally decouples **tool proposal** from **tool authorization**:

1. An LLM runtime (OpenAI, Gemini, Anthropic, or an MCP client) fetches `GET /api/v1/policies` to discover available tool names, descriptions, and target services.
2. The LLM proposes `{ prompt, requestedTool, targetService }` and forwards the **end user's verified OIDC Bearer JWT** (never a shared privileged service key) to `POST /api/v1/agent/execute`.
3. Even if prompt injection coerces the LLM into selecting `revoke_api_key`, AgentGate's `evaluatePolicy()` deterministically denies execution (`403`) whenever the caller's verified JWT lacks `admin` or `admin:revoke`.

---

## 6. Horizontal Scaling Blueprint

AgentGate's reference deployment uses per-instance in-memory rate buckets and audit ring buffers for zero external infrastructure friction. For multi-replica enterprise clusters:

- **Shared Quota Store**: Replace `SlidingWindowRateLimiter` with a Redis sorted-set Lua script (`ZREMRANGEBYSCORE` + `ZADD` + `ZCARD`) keyed by `rl:${identity.sub}`.
- **Durable Audit Pipeline**: Tee `AuditStore.record()` events to an OpenTelemetry collector, Kafka topic, or SIEM (e.g., Choreo Observability / Splunk / Datadog) while retaining the bounded ring buffer for live SOC UI queries.
- **Two-Layer Defense**: Combine **Choreo API Management** edge rate limiting & analytics with AgentGate's per-subject application limiter and `TRUST_PROXY=true`.
