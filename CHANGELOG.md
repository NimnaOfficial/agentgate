# Changelog

All notable changes to **AgentGate** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.2.0] - 2026-12-18

### Added
- **Live Choreo Cloud IAM (ThunderID) OIDC PKCE Sign-In** (`frontend/src/utils/choreoAuth.ts`): Integrated lazy-loaded `@thunderid/browser@1.34.0` (`~79 kB` gzip async chunk) with `enablePKCE: true` (`S256`), `scopes: ["openid", "profile", "email", "roles"]`, explicit `/.well-known/openid-configuration` discovery, `/auth/callback` SPA redirect support (`frontend/public/_redirects`), and one-click **Sign in with Choreo IAM** / **Sign Out** controls in `IdentityPanel.tsx`.
- **6-Point Cryptographic JWT Verification** (`backend/src/auth.ts`): Added explicit asymmetric algorithm allow-list (`RS256`, `RS384`, `RS512`, `ES256`, `ES384`, `ES512`, `PS256`), mandatory non-empty `sub` enforcement, tight `clockTolerance: 5s`, and pinned `iss`/`aud` verification.
- **Diagnostic 403 Hint**: Added optional `hint` on `403 POLICY_DENIED` responses (and `backend/openapi.yaml`) when a verified OIDC token carries zero recognized roles/scopes.
- **Screen-Safe JWT Auto-Masking**: Auto-masks live Choreo access tokens in the HUD (`[MASKED FOR SCREEN SAFETY]`) with `[REVEAL TOKEN]` / `[MASK TOKEN]` toggle for safe demos and video walkthroughs.
- **Live Production Smoke Verifier** (`backend/scripts/verify-live.mjs`): Zero-dependency Node 20 CLI verifying `health`, `policies`, `401` unauthenticated/forged/demo-header rejection, authenticated tool execution across all 3 risk tiers, and `audit` scoping.
- **Choreo Container Security Compliance**: Updated `backend/Dockerfile` to run as numeric non-root **`USER 10001`** (`10001:10001` ownership on `/app`).
- **CI OpenAPI Validation**: Added Redocly OpenAPI 3.0.3 lint and explicit frontend `typecheck` to `.github/workflows/ci.yml`.
- **Enterprise Documentation Suite**: Added `docs/DEPLOYMENT.md`, `backend/README.md`, and live 4-layer production verification documentation across `README.md`, `docs/ARCHITECTURE.md`, and `SECURITY.md`.

### Fixed
- Memoized `completeChoreoCallbackOrRestore()` in `choreoAuth.ts` to prevent React 19 `<StrictMode>` double-effect callback races from causing an OIDC redirect loop.

---

## [1.1.0] - 2026-12-18

### Added
- **Aerospace Tactical Command HUD** (`frontend/`): Rebuilt the Security Operations Console into a 3-column tactical HUD featuring a blueprint grid, perimeter calibration rulers, corner L-brackets, and surgical semantic telemetry accents.
- **Interactive 3D Orbital Policy Core** (`TacticalGlobe.tsx`): 1,750-dot Fibonacci dot-matrix `<canvas>` sphere with drag-to-orbit inertia, calibrated compass ticks, holographic scanline sweep, live plotted service nodes, orbital arcs, and verdict-reactive shockwaves & laser spikes.
- **Live Analytics & Ergonomics**: Added `[B]` Evaluation Latency Waveform (`P95`), `[E]` Decision Density Matrix heatmap, 4-stage hands-free Auto-Tour (`▶ RUN FULL TOUR`), live **`CURL`** command generator tab, `[LOAD SAMPLE JWT]` helper, live sliding-window quota reset countdown, `Ctrl+Enter` shortcut, and tactical toast notifications.
- **Open-Source Community Standards**: Added `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, and GitHub issue/PR templates.

### Fixed
- Resolved a `prefers-reduced-motion` + `ResizeObserver` canvas clear issue in `TacticalGlobe.tsx` and eliminated pipeline node label truncation.

---

## [1.0.0] - 2026-12-18

### Added
- **Modular Policy-Gated Backend (`backend/`)**: Separated into `config.ts`, `types.ts`, `auth.ts`, `policy.ts`, `rateLimiter.ts`, `audit.ts`, `app.ts`, and `server.ts`.
- **Fail-Closed OIDC / JWKS Verification & Risk-Tiered Policy Engine**: Cryptographic JWT verification (`jose`), WSO2 Asgardeo/Choreo role prefix normalization, live `GET /api/v1/policies`, per-subject sliding-window rate limiter with CORS `exposedHeaders`, identity-scoped `GET /api/v1/audit`, 2-decimal `hrtime` latency, and `X-Request-Id` tracing.
- **OpenAPI 3.0.3 Contract, Tests & CI**: Complete `backend/openapi.yaml`, 11-test integration + live RS256 JWKS test suite, multi-stage `Dockerfile` with `HEALTHCHECK`, MIT `LICENSE`, and GitHub Actions CI.
