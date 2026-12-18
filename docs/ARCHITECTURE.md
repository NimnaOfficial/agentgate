# AgentGate — Technical Architecture

This document details AgentGate's internal execution pipeline, security invariants, extension points, and alignment with enterprise cloud API & identity governance patterns (Choreo Cloud / Choreo IAM / Asgardeo).

---

## 1. End-to-End Request Lifecycle

Every protected call to `POST /api/v1/agent/execute` passes through a deterministic 6-stage pipeline. Order of execution is an explicit security invariant:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Agent / Tactical HUD
    participant Trace as X-Request-Id + hrtime
    participant Auth as OIDC / JWKS Gate
    participant Val as Schema Validator
    participant Quota as Sliding-Window Limiter
    participant Policy as RBAC + Scope Engine
    participant Tool as Downstream Tool
    participant Audit as Audit Ring Buffer

    Client->>Trace: POST /api/v1/agent/execute
    Trace->>Auth: Attach requestId & monotonic start time
    alt Missing / Invalid JWT (or missing OIDC_JWKS_URI)
        Auth->>Audit: Record 401 / 500 DENIED (tool: auth_gate)
        Auth-->>Client: 401 UNAUTHENTICATED / INVALID_TOKEN (or 500 fail-closed)
    else Verified Identity (sub, roles, scopes)
        Auth->>Val: req.identity attached
        alt Invalid body / unknown tool / bad targetService
            Val-->>Client: 400 BAD_REQUEST / INVALID_JSON
        else Validated Payload
            Val->>Quota: check(identity.sub)
            alt Subject Quota Exceeded
                Quota->>Audit: Record 429 RATE_LIMITED
                Quota-->>Client: 429 + Retry-After + X-RateLimit-Remaining: 0
            else Within Quota
                Quota->>Policy: evaluatePolicy(identity, requestedTool)
                alt Role & Scope Missing
                    Policy->>Audit: Record 403 DENIED
                    Policy-->>Client: 403 POLICY_DENIED (exact requiredScope & allowedRoles)
                else Policy Allowed
                    Policy->>Tool: executeTool(tool, targetService, identity.sub)
                    Tool->>Audit: Record 200 ALLOWED
                    Tool-->>Client: 200 + result + auditId + X-RateLimit-*
                end
            end
        end
    end
```

### Why This Ordering Is Non-Negotiable
1. **Authentication before Quota**: Unauthenticated internet traffic cannot exhaust an authenticated user's rate-limit bucket.
2. **Validation before Quota & Execution**: Malformed requests or unknown tool names are rejected immediately (`400`) without mutating state or executing fallback tools.
3. **Quota before Policy**: High-volume credential/policy probing is throttled (`429`) before evaluating fine-grained tool permissions.
4. **Policy before Execution**: Downstream systems are physically unreachable unless `evaluatePolicy()` succeeds.
5. **Audit on Every Security Decision**: `401`, `500` (fail-closed), `429`, `403`, and `200` outcomes all persist immutable audit entries tagged with `requestId` and 2-decimal `hrtime` latency.

---

## 2. Backend Module Boundaries (`backend/src/`)

| Module | Responsibility |
| --- | --- |
| `config.ts` | Parses and validates environment variables. Fails closed by defaulting `AUTH_MODE` (including unrecognized values) strictly to `oidc`. |
| `types.ts` | Strict TypeScript domain contracts (`Identity`, `ToolPolicy`, `AuditEvent`, `RateLimitResult`, `AppConfig`). |
| `auth.ts` | Cryptographic JWT verification via `jose` (`createRemoteJWKSet` + `jwtVerify`), claim normalization (`roles`, `groups`, `role`, `realm_access.roles`, `scope`, `scp`, WSO2 Asgardeo prefixes), and explicit opt-in `demo` boundary. |
| `policy.ts` | Single source of truth for `TOOL_POLICIES`, `KNOWN_SERVICES`, deterministic intent routing (`resolveToolFromPrompt`), RBAC + OAuth2 scope evaluation (`evaluatePolicy`), and downstream tool adapters (`executeTool`). |
| `rateLimiter.ts` | Per-subject sliding-window limiter (`SlidingWindowRateLimiter`) with periodic stale-bucket pruning and standard `X-RateLimit-*` / `Retry-After` calculations. |
| `audit.ts` | Bounded in-memory ring buffer (`AuditStore`) enforcing `organization` visibility for `admin` and strict `self` filtering (`e.sub === identity.sub`) for all other roles. |
| `app.ts` | Pure `createApp(overrides?)` Express factory (no port binding) enabling isolated integration tests and clean middleware composition (Helmet, CORS with `exposedHeaders`, JSON error trap, 404 JSON fallback, non-leaking global 500 handler). |
| `server.ts` | Process entrypoint loading `dotenv/config`, emitting security posture banners, binding `0.0.0.0:PORT`, and handling graceful `SIGINT`/`SIGTERM` shutdown. |

---

## 3. Swapping In an LLM Function-Calling Runtime

AgentGate intentionally decouples **tool selection** from **tool authorization**:

- Today, if the caller omits `requestedTool`, `resolveToolFromPrompt(prompt)` deterministically maps natural-language intent to a registered `ToolName`.
- To connect OpenAI, Gemini, Anthropic, or an MCP orchestrator:
  1. Let the LLM propose `{ requestedTool, targetService }` using `GET /api/v1/policies` as its dynamic tool schema.
  2. Forward the caller's real OIDC Bearer JWT (never a shared admin service token!) to `POST /api/v1/agent/execute`.
  3. Even if prompt injection tricks the LLM into proposing `revoke_api_key`, AgentGate's `evaluatePolicy()` deterministically blocks execution (`403`) whenever the human/agent identity lacks `admin` or `admin:revoke`.

---

## 4. Production Scaling Notes

For multi-replica production deployments behind Choreo API Gateway:
- Replace `SlidingWindowRateLimiter`'s local `Map` with a shared Redis sliding-window counter (`ZREMRANGEBYSCORE` / `ZADD` Lua script).
- Stream `AuditStore.record()` events to a durable SIEM or OpenTelemetry log sink alongside the in-memory UI buffer.
- Set `TRUST_PROXY=true` and pin `OIDC_ISSUER`, `OIDC_AUDIENCE`, and `ALLOWED_ORIGINS`.
