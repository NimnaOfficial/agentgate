# AgentGate Tactical Command HUD (`frontend/`)

React 19 + Vite + TypeScript Tactical Security Operations Console for the **AgentGate**
policy-gated AI agent & identity gateway. Live production demo: **[`https://agentgatex.vercel.app`](https://agentgatex.vercel.app)**.

---

## Key Capabilities

- **Interactive 3D Orbital Policy Core** (`TacticalGlobe.tsx`): 1,750-dot Fibonacci dot-matrix `<canvas>` sphere with drag-to-orbit inertia, holographic scanline sweep, calibrated compass ticks, glowing telemetry clusters, live plotted nodes (`CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, `AUTH-GATEWAY`), animated orbital trajectories, and verdict-reactive shockwaves & laser spikes
- **Choreo Cloud IAM (ThunderID) PKCE Sign-In** (`utils/choreoAuth.ts`): Lazy-loaded `@thunderid/browser` (`~79 kB` gzip async chunk), PKCE `S256`, `scopes: ["openid", "profile", "email", "roles"]`, React 19 StrictMode-safe memoized callback exchange, automatic URL query cleanup (`?code=&state=`), and `/auth/callback` static SPA redirect (`public/_redirects`)
- **Caller Identity Dossier & Screen-Safe JWT Inspector** (`IdentityPanel.tsx`): Dual posture beacons (`AUTH GATE` / `QUOTA GUARD`), Local Role Simulator (`Anonymous` / `Viewer` / `Operator` / `Admin`), and **OIDC JWT** mode featuring **Sign in with Choreo IAM**, **Sign Out**, automatic **screen-share raw JWT masking** (`[MASKED FOR SCREEN SAFETY]` + `[REVEAL TOKEN]` toggle), `[LOAD SAMPLE JWT]`, decoded Header/Payload/Claims, role & scope pills, and live ticking expiration countdown
- **Live Telemetry KPI Strip & Ticking Quota Gauge** (`KpiBar.tsx`): Real-time evaluations, allow rate %, `401`/`403`/`429` counts, average latency (`ms`), and sliding-window Subject Quota progress bar with live reset countdown
- **6-Stage Execution Pipeline Trace & Hands-Free Auto-Tour** (`PipelineVisualizer.tsx`, `DemoScenarios.tsx`): Visualizes `IDENTITY → AUTH GATE → QUOTA → POLICY → EXECUTE → AUDIT LOG` and supports one-click scenarios plus **`▶ RUN FULL TOUR`** sequential playback
- **Live Policy Registry (`[A]`), Latency Waveform (`[B]`), Decision Telemetry (`[C]`), & Decision Density Matrix (`[E]`)**: Hydrated live from `/api/v1/policies`, `/api/v1/agent/execute`, and `/api/v1/audit`, including a live **`CURL`** generator tab and `Ctrl+Enter` execution shortcut
- **Identity-Scoped Forensic Audit Log (`[F]`)** (`AuditConsole.tsx`): Status filter pills, instant search, expandable forensic details (`auditId`, `requestId`, `authSource`, ISO timestamp), Refresh, Copy JSON, Export JSON, and tactical toast notifications

---

## Local Setup

```bash
npm ci
cp .env.example .env.local   # set VITE_API_BASE_URL & optional VITE_CHOREO_* vars
npm run dev                  # http://localhost:5173
```

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | AgentGate backend or Choreo Cloud Gateway invoke URL (no trailing slash) |
| `VITE_CHOREO_IAM_BASE_URL` | Choreo IAM issuer URL (e.g. `https://<env>-iam.dp1.us.cloud.choreolabs.io`) |
| `VITE_CHOREO_CLIENT_ID` | Choreo IAM SPA Client ID |
| `VITE_CHOREO_REDIRECT_URI` | OAuth callback URL (optional — defaults to `window.location.origin`) |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run typecheck` | TypeScript project check (`tsc -b --noEmit`) |
| `npm run lint` | ESLint (`typescript-eslint`, React Hooks / React Compiler rules) |
| `npm run build` | Typecheck + production bundle to `dist/` |
| `npm run preview` | Serve the production build locally |

> `VITE_*` variables are embedded at build time. Trigger a fresh build whenever changing target URLs or OIDC settings.
