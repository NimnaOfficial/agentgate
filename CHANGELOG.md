# Changelog

All notable changes to **AgentGate** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.1.0] - 2026-12-18

### Added
- **Aerospace Tactical Command HUD** (`frontend/`): Rebuilt the Security Operations Console into a 3-column tactical interface featuring a blueprint grid, perimeter calibration rulers, corner L-brackets, and surgical telemetry accents.
- **Interactive 3D Orbital Policy Core** (`TacticalGlobe.tsx`): 1,750-dot Fibonacci dot-matrix `<canvas>` sphere with drag-to-orbit inertia, calibrated compass ticks, holographic scanline sweep, live plotted service nodes (`CHOREO IAM`, `EDGE-PROXY`, `BILLING-API`, `AUTH-GATEWAY`), and verdict-reactive shockwaves and laser spikes.
- **Live Telemetry Visualizations**: Added `[B]` Evaluation Latency Waveform (`LatencyWaveform.tsx`) with `P95` metrics and `[E]` Decision Density Matrix (`DecisionMatrix.tsx`) radial-glow heatmap.
- **Hands-Free 4-Stage Auto-Tour**: Added `▶ RUN FULL TOUR` / `■ STOP TOUR` sequential playback of `401` → `403` → `200` → `429` scenarios for live demos and walkthroughs.
- **Live cURL Generator & Sample JWT Loader**: Added a `CURL` tab inside `[C]` Decision Telemetry, a `[LOAD SAMPLE JWT]` helper inside the OIDC JWT Inspector, live sliding-window quota reset countdowns, `Ctrl+Enter` execution shortcut, and tactical toast notifications.
- **Open-Source Documentation Suite**: Added `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, and GitHub issue/PR templates.

### Fixed
- Resolved a `prefers-reduced-motion` + `ResizeObserver` canvas clear issue in `TacticalGlobe.tsx` so the 3D sphere renders reliably across all display accessibility settings.
- Eliminated pipeline node label truncation across desktop and tablet breakpoints.

---

## [1.0.0] - 2026-12-18

### Added
- **Modular Policy-Gated Backend (`backend/`)**: Separated into `config.ts`, `types.ts`, `auth.ts`, `policy.ts`, `rateLimiter.ts`, `audit.ts`, `app.ts`, and `server.ts`.
- **Fail-Closed OIDC / JWKS Verification**: Cryptographic JWT validation via `jose`, WSO2 Asgardeo role prefix normalization (`Application/*`, `Internal/*`), and strict zero-privilege defaults.
- **Live Policy Registry (`GET /api/v1/policies`)**: Authoritative risk-tiered tool catalog (`LOW`, `MEDIUM`, `HIGH`).
- **Per-Subject Sliding-Window Rate Limiter**: Emits `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` headers (exposed via CORS `exposedHeaders`).
- **Identity-Scoped Audit Store (`GET /api/v1/audit`)**: Organization-wide visibility for `admin` and strict `sub`-scoped isolation for non-admins with 2-decimal `hrtime` latency precision and `X-Request-Id` correlation.
- **Validated OpenAPI 3.0.3 Contract**: Complete `backend/openapi.yaml` ready for Choreo API Manager import.
- **Automated Test Suite & CI**: 11 integration tests (including live RS256 JWKS verification), hardened multi-stage non-root `Dockerfile` with `HEALTHCHECK`, `SECURITY.md`, MIT `LICENSE`, and GitHub Actions CI (`ci.yml`).
