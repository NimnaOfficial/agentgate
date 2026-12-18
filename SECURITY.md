# Security Policy

AgentGate is a security boundary for AI agent tool execution. We treat any
weakness in identity verification, policy evaluation, quota enforcement, or
audit isolation as a high-priority issue.

## Security Guarantees

| Guarantee | Behavior |
| --- | --- |
| **Fail-closed by default** | `AUTH_MODE` defaults to `oidc`. Unrecognized values also fall back to `oidc`. |
| **Missing JWKS** | In `oidc` mode with no valid `OIDC_JWKS_URI`, protected routes return `500 OIDC_NOT_CONFIGURED`. No request is ever authorized. |
| **Missing / empty Bearer token** | `401 UNAUTHENTICATED`. The rejection is written to the audit log. |
| **Malformed, expired, or wrong-signature JWT** | `401 INVALID_TOKEN` (verified with `jose` against the remote JWKS). |
| **Issuer / audience mismatch** | `401 INVALID_TOKEN` when `OIDC_ISSUER` / `OIDC_AUDIENCE` are set. |
| **Demo header in OIDC mode** | `X-Demo-Role` is ignored completely; the caller gets `401`. |
| **Least privilege** | A verified JWT with no recognized role and no matching scope gets **no roles** and is denied (`403`). |
| **Policy denial** | `403 POLICY_DENIED`. The tool is never executed. |
| **Quota** | Per-subject sliding window; `429` with `Retry-After`, `X-RateLimit-Remaining: 0`, evaluated before policy and execution. |
| **Audit isolation** | `admin` sees organization-wide events; every other subject sees only events for its own verified `sub`. |
| **No leakage** | Global error handler returns a generic JSON envelope with `requestId`; stack traces never reach clients. |
| **Input validation** | Prompt length cap (1000), allow-listed tool names, `targetService` pattern `^[a-zA-Z0-9._-]{1,64}$`, 64 KB body limit, malformed JSON → `400`. |

### Demo Mode Boundary

`AUTH_MODE=demo` exists **only** for local evaluation. When enabled:

- the server logs a `NOTICE` at startup,
- `GET /api/v1/health` reports `"authMode": "demo"`,
- the SOC console shows a persistent **DEMO MODE ACTIVE** ribbon.

Never deploy with `AUTH_MODE=demo`.

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.x | ✅ |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security problems.

1. Use GitHub's private vulnerability reporting:
   **Security → Report a vulnerability** on
   [NimnaOfficial/agentgate](https://github.com/NimnaOfficial/agentgate/security/advisories/new).
2. Include reproduction steps, affected version/commit, and impact.
3. You will receive an acknowledgement within **72 hours** and a remediation
   plan within **7 days** for confirmed issues.

We follow coordinated disclosure and will credit reporters who wish to be named.

## Operational Hardening Checklist

- [ ] `AUTH_MODE=oidc` and `OIDC_JWKS_URI` set to your Choreo IAM / Asgardeo JWKS endpoint
- [ ] `OIDC_ISSUER` and `OIDC_AUDIENCE` set to pin token origin and intended audience
- [ ] `ALLOWED_ORIGINS` restricted to the deployed console URL
- [ ] `.env` files excluded from version control (enforced by `.gitignore`)
- [ ] For multi-replica deployments, replace the in-memory rate limiter and audit buffer with a shared store (e.g. Redis) and a durable audit sink
