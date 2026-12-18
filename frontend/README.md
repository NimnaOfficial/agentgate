# AgentGate Tactical Command HUD (Frontend)

React 19 + Vite + TypeScript Tactical Security Operations Console for the AgentGate
policy-gated AI agent & identity gateway.

## Architecture & Visual Design

Built as a high-density, aerospace-inspired monochrome tactical HUD (`#020204` blueprint
grid, 1px hairline chrome, corner L-brackets, calibration rulers, and surgical semantic
telemetry spikes in cyan, emerald, amber, crimson, and violet):

- **Orbital Zero-Trust Policy Core**: Interactive HTML5 `<canvas>` 3D dot-matrix sphere
  plotting `CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, and `AUTH-GATEWAY` with live
  orbital arcs, amber telemetry clusters, and laser verdict spikes reacting to every request
- **Live Telemetry KPI Strip & Quota Gauge**: Real-time evaluations, allow rate %,
  401/403/429 counters, average latency (`ms`), and sliding-window quota progress bar
- **6-Stage Execution Pipeline Trace**: Highlights the exact stage (`IDENTITY → AUTH GATE → QUOTA → POLICY → EXECUTE → AUDIT LOG`) where a call passed or halted
- **One-Click Security Lifecycle Scenarios**: Instant triggers for Zero-Trust (`401`),
  PrivEsc Block (`403`), Admin Execute (`200`), and Quota Burst (`429`)
- **Caller Identity Dossier & OIDC JWT Inspector**: Early-warning posture beacons, local
  role simulator (`Anonymous` / `Viewer` / `Operator` / `Admin`), and full OIDC Bearer JWT
  decoder (Header, Payload, Claims, roles/scopes pills, and live ticking expiry countdown)
- **Live Policy Registry (`[A]`), Latency Waveform (`[B]`), Decision Telemetry (`[C]`), & Decision Density Matrix (`[E]`)**: All hydrated live from `/api/v1/policies`, `/api/v1/agent/execute`, and `/api/v1/audit`
- **Identity-Scoped Forensic Audit Log (`[F]`)**: Status filter pills, search, expandable
  forensic details (`auditId`, `requestId`, `authSource`, ISO timestamp), and Copy/Export JSON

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
| `npm run lint` | ESLint (`typescript-eslint`, React Hooks / React Compiler rules) |
| `npm run typecheck` | TypeScript project check |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the production build locally |

> `VITE_API_BASE_URL` is baked in at build time. Set it to your Choreo-hosted
> backend URL before running `npm run build` for deployment.
