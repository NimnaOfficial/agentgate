# Contributing to AgentGate

Thank you for your interest in contributing to **AgentGate**! We welcome bug reports, security improvements, UI/UX refinements, and documentation enhancements.

---

## 1. Local Development Setup

**Prerequisites:** Node.js `20+`, npm `10+`, Git.

```bash
git clone https://github.com/NimnaOfficial/agentgate.git
cd agentgate
npm run install:all
```

Start backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend (local demo mode)
cd backend
cp .env.example .env
npm run dev

# Terminal 2 — Frontend Tactical HUD
cd frontend
npm run dev
```

---

## 2. Verification Before Opening a Pull Request

Every pull request must pass the full verification suite cleanly with zero errors or warnings:

```bash
npm run verify
```

This runs:
1. `backend` TypeScript check (`tsc --noEmit`)
2. `frontend` TypeScript check (`tsc -b --noEmit`)
3. `backend` integration & live RS256 JWKS test suite (`npm --prefix backend test`)
4. `frontend` ESLint check (`eslint .`)
5. `backend` & `frontend` production builds

If you modify API routes, headers, or schemas, also update `backend/openapi.yaml` and validate it:

```bash
npx @redocly/cli lint backend/openapi.yaml
```

---

## 3. Non-Negotiable Security Standards

All contributions must preserve AgentGate's security invariants:

- **`AUTH_MODE=oidc` fails closed**: Never bypass or relax JWT signature, issuer, audience, or JWKS verification.
- **Zero-privilege default**: Authenticated tokens without recognized roles or scopes must never receive implicit permissions.
- **No secrets in Git**: Never commit `.env` files, real tokens, private keys, or credentials.
- **No `any` silencing**: Fix TypeScript errors at their root cause with explicit types.
- **Audit isolation**: Non-`admin` callers must never see another subject's audit records.

For security vulnerabilities, do **not** open a public PR or issue—follow [SECURITY.md](SECURITY.md).

---

## 4. Commit & Pull Request Conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(backend): ...` — new capability or endpoint
- `feat(ui): ...` — new Tactical HUD component or interaction
- `fix(...): ...` — bug fix with regression test
- `docs: ...` — documentation or OpenAPI updates
- `chore: ...` — tooling, dependencies, or CI maintenance

Please fill out the pull request template completely and include screenshots or test output for UI/API changes.
