---
name: Bug Report
about: Report a reproducible bug in AgentGate (for security vulnerabilities, use SECURITY.md instead)
title: "[Bug]: "
labels: bug
---

## Bug Description

A clear and concise summary of what went wrong.

> **Security Note:** If this is a vulnerability affecting authentication, RBAC/scope enforcement, or audit isolation, please do **not** file a public issue—follow [SECURITY.md](../../SECURITY.md) for private reporting.

## Steps to Reproduce

1. Environment (`AUTH_MODE=demo` or `AUTH_MODE=oidc`, Node version, browser)
2. Request / UI action performed
3. Observed HTTP status / error response

## Expected Behavior

What should have happened instead.

## Logs / Screenshots

Attach sanitized logs or screenshots (redact any real JWTs or secrets).
