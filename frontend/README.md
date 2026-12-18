# AgentGate SOC Console (Frontend)

React 19 + Vite + TypeScript Security Operations Console for the AgentGate
policy-gated AI agent gateway.

## Features

- **Live telemetry KPI bar**: evaluations, allow rate, 401/403/429 counts, average latency, and a per-subject quota gauge
- **Policy execution pipeline visualizer**: highlights the exact stage where a request passed or was stopped
- **One-click demo scenarios**: Zero-Trust (401), Privilege Escalation (403), Authorized (200), Quota Burst (429)
- **Caller identity & JWT inspector**: switch between the local role simulator and an OIDC Bearer JWT; decodes header and payload, shows a live expiry countdown, and lists issuer, subject, roles, and scopes
- **Live policy matrix**: loaded from `GET /api/v1/policies`, with a predicted outcome for the current identity
- **Pro audit trail console**: status filter pills, search, expandable rows, and Copy/Export JSON

## Run

```bash
npm ci
cp .env.example .env.local   # optional: VITE_API_BASE_URL (defaults to http://localhost:8080)
npm run dev                  # http://localhost:5173
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run lint` | ESLint (typescript-eslint, React Hooks / React Compiler rules) |
| `npm run typecheck` | TypeScript project check |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the production build locally |

> `VITE_API_BASE_URL` is baked in at build time. Set it to your Choreo-hosted
> backend URL before running `npm run build` for deployment.
