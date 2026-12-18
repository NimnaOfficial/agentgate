# Security Policy

AgentGate is a zero-trust security boundary for AI agent tool execution. Weaknesses in identity verification, algorithm enforcement, RBAC/scope evaluation, quota isolation, or audit scoping are treated as high-priority security issues.

---

## Security Invariants & Fail-Closed Guarantees

| Security Boundary | Enforced Behavior |
| --- | --- |
| **Fail-closed default** | `AUTH_MODE` defaults strictly to `oidc`. Unrecognized values log a warning and fail closed to `oidc`. |
| **Missing / invalid JWKS URI** | In `oidc` mode without a valid HTTP(S) `OIDC_JWKS_URI`, Bearer requests fail closed with `500 OIDC_NOT_CONFIGURED` and write an audit event. |
| **Missing / empty Bearer token** | Returns `401 UNAUTHENTICATED` and writes an audit event (`tool: auth_gate`). |
| **6-point JWT verification** | Verifies remote JWKS signature, explicit asymmetric algorithm allow-list (`RS256`/`RS384`/`RS512`/`ES256`/`ES384`/`ES512`/`PS256`—blocks `alg=none` and `HS*`), mandatory non-empty `sub`, `exp`/`nbf` (`clockTolerance: 5s`), `iss` (`OIDC_ISSUER`), and `aud` (`OIDC_AUDIENCE`). Any failure returns `401 INVALID_TOKEN`. |
| **Demo header in OIDC mode** | `X-Demo-Role` is completely ignored in `AUTH_MODE=oidc`; callers without a valid Bearer JWT receive `401`. |
| **Zero-privilege default** | A verified OIDC JWT with no recognized roles and no matching tool scopes receives `roles: []` and is denied (`403 POLICY_DENIED`) with a diagnostic `hint`. |
| **Policy denial** | Returns `403 POLICY_DENIED`; downstream tool handlers are never invoked. |
| **Per-subject sliding-window quota** | Keyed strictly by verified `identity.sub`; returns `429 RATE_LIMITED` with `Retry-After` and `X-RateLimit-Remaining: 0` before policy/execution. |
| **Audit isolation** | `GET /api/v1/audit` grants `scope: "organization"` exclusively to verified `admin` callers; all other subjects receive `scope: "self"` filtered strictly by `e.sub === identity.sub`. |
| **Input & payload hardening** | 64 KB JSON body limit, 1000-character prompt cap, allow-listed `requestedTool`, regex-validated `targetService` (`^[a-zA-Z0-9._-]{1,64}$`), JSON `400` on malformed payloads, JSON `404` fallback, and non-leaking global `500` error handler. |
| **Container hardening** | Multi-stage Node 20 Alpine image runs as numeric non-root **`USER 10001`** with `/app` owned by `10001:10001` and a native `/api/v1/health` `HEALTHCHECK`. |
| **UI token protection** | Live Choreo IAM Bearer tokens are stored in tab-scoped `sessionStorage` and auto-masked in the Tactical HUD (`[MASKED FOR SCREEN SAFETY]`) to reduce accidental exposure during screen sharing. |

### Demo Mode Boundary

`AUTH_MODE=demo` exists **solely** for local developer evaluation:
- Emits a prominent `NOTICE` in server logs on startup.
- Reports `"authMode": "demo"` on `GET /api/v1/health`.
- Renders a persistent **DEMO MODE ACTIVE** warning ribbon in the Tactical HUD.

**Never deploy to cloud or public environments with `AUTH_MODE=demo`.**

---

## Supported Versions

| Version | Supported |
| --- | :---: |
| `1.x` | ✅ |

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue or pull request for security vulnerabilities.

1. Report privately via GitHub Security Advisories:  
   **Security → Report a vulnerability** on [NimnaOfficial/agentgate](https://github.com/NimnaOfficial/agentgate/security/advisories/new).
2. Include reproduction steps, affected version/commit SHA, and security impact.
3. Maintainers acknowledge reports within **72 hours** and target a remediation plan within **7 days** for confirmed findings.

---

## Production Security Checklist

- [ ] `AUTH_MODE=oidc` set in backend runtime
- [ ] `OIDC_ISSUER`, `OIDC_JWKS_URI`, and `OIDC_AUDIENCE` pinned to your Choreo IAM / Asgardeo application
- [ ] `ALLOWED_ORIGINS` restricted strictly to deployed frontend origin(s) (no trailing slashes, no `*`)
- [ ] `TRUST_PROXY=true` enabled behind Choreo API Gateway / Render / reverse proxies
- [ ] Choreo IAM **Access Token** exposes `roles` and `email`; test accounts follow least privilege (`viewer`, `operator`, `admin`)
- [ ] No `.env`, `.env.local`, real JWTs, or credentials committed (`git status` clean)
