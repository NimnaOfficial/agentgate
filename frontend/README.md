# AgentGate Tactical Command HUD (Frontend)

React 19 + Vite + TypeScript Tactical Security Operations Console for the AgentGate
policy-gated AI agent & identity gateway.

## Features

- **Interactive 3D Orbital Policy Core** (`TacticalGlobe.tsx`): 1,750-dot Fibonacci dot-matrix `<canvas>` sphere with drag-to-orbit inertia, holographic scanline sweep, calibrated compass ticks, glowing telemetry clusters, live plotted nodes (`CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, `AUTH-GATEWAY`), orbital arcs, and verdict-reactive shockwaves & laser spikes
- **Live Telemetry KPI Strip & Ticking Quota Gauge** (`KpiBar.tsx`): Real-time evaluations, allow rate %, `401`/`403`/`429` counters, average latency (`ms`), and sliding-window Subject Quota progress bar with live reset countdown
- **6-Stage Execution Pipeline Trace** (`PipelineVisualizer.tsx`): Highlights the exact stage (`IDENTITY → AUTH GATE → QUOTA → POLICY → EXECUTE → AUDIT LOG`) where each request succeeded or halted
- **One-Click Scenarios & 4-Stage Auto-Tour** (`DemoScenarios.tsx`): Trigger *Zero-Trust Gate (`401`)*, *PrivEsc Block (`403`)*, *Admin Execute (`200`)*, and *Quota Burst (`429`)* individually or play all four sequentially via **`▶ RUN FULL TOUR`**
- **Caller Identity Dossier & Full OIDC JWT Inspector** (`IdentityPanel.tsx`): Dual early-warning beacons (`AUTH GATE` / `QUOTA GUARD`), local role simulator (`Anonymous` / `Viewer` / `Operator` / `Admin`), and OIDC Bearer JWT mode with `[LOAD SAMPLE JWT]`, decoded Header & Payload tabs, role/scope claim pills, and live ticking expiry countdown
- **Live Policy Registry (`[A]`), Latency Waveform (`[B]`), Decision Telemetry (`[C]`), & Decision Density Matrix (`[E]`)**: Hydrated live from `/api/v1/policies`, `/api/v1/agent/execute`, and `/api/v1/audit`—including a live auto-generated **`CURL`** command tab and `Ctrl+Enter` execution shortcut
- **Identity-Scoped Forensic Audit Log (`[F]`)**: Status filter pills, search, expandable forensic drawer (`auditId`, `requestId`, `authSource`, ISO timestamp), Refresh, Copy JSON, Export JSON, and tactical toast notifications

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
