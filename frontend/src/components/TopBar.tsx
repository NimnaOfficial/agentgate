import type { HealthResponse, UiAuthMode } from "../types.ts";

interface TopBarProps {
  apiBase: string;
  health: HealthResponse | null;
  backendOnline: boolean | null;
  uiAuthMode: UiAuthMode;
  onChangeAuthMode: (mode: UiAuthMode) => void;
  onRefreshHealth: () => void;
}

export function TopBar({
  apiBase,
  health,
  backendOnline,
  uiAuthMode,
  onChangeAuthMode,
  onRefreshHealth
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="24" height="24" fill="none">
            <path
              d="M14 2.5L24 7V14.2C24 20.1 19.7 24.8 14 26.5C8.3 24.8 4 20.1 4 14.2V7L14 2.5Z"
              stroke="url(#agGrad)"
              strokeWidth="2"
              fill="rgba(139, 92, 246, 0.14)"
            />
            <path
              d="M10.2 14.3L12.8 17L18 11.4"
              stroke="#22D3EE"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <defs>
              <linearGradient id="agGrad" x1="4" y1="2.5" x2="24" y2="26.5" gradientUnits="userSpaceOnUse">
                <stop stopColor="#22D3EE" />
                <stop offset="1" stopColor="#8B5CF6" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <div className="brand-title-row">
            <h1>AgentGate</h1>
            <span className="version-tag">v{health?.version ?? "1.0.0"}</span>
            <span className="pillar-tag">ZERO-TRUST AI GATEWAY</span>
          </div>
          <div className="subtitle">
            Policy-Gated AI Agent Tool &amp; Identity Gateway ·{" "}
            <span className="mono">{apiBase}</span>
          </div>
        </div>
      </div>

      <div className="topbar-controls">
        <div className="status-cluster">
          <button
            type="button"
            className={`status-pill ${
              backendOnline === true
                ? "status-online"
                : backendOnline === false
                  ? "status-offline"
                  : "status-pending"
            }`}
            onClick={onRefreshHealth}
            title="Click to re-check backend /api/v1/health"
          >
            <span className="status-dot" />
            {backendOnline === true
              ? "GATEWAY ONLINE"
              : backendOnline === false
                ? "GATEWAY OFFLINE"
                : "CHECKING..."}
          </button>

          {health && (
            <span
              className={`mode-pill ${
                health.authMode === "oidc" ? "mode-oidc" : "mode-demo"
              }`}
              title={
                health.authMode === "oidc"
                  ? health.oidcConfigured
                    ? "Backend enforces OIDC JWKS cryptographic JWT validation"
                    : "Backend is in OIDC mode without OIDC_JWKS_URI (failing closed)"
                  : "Backend is running local opt-in DEMO mode (X-Demo-Role)"
              }
            >
              SERVER: {health.authMode.toUpperCase()}
              {health.authMode === "oidc" &&
                (health.oidcConfigured ? " · JWKS READY" : " · FAIL-CLOSED")}
            </span>
          )}
        </div>

        <div className="segmented-toggle" role="tablist" aria-label="Authentication Mode">
          <button
            type="button"
            role="tab"
            aria-selected={uiAuthMode === "demo"}
            className={uiAuthMode === "demo" ? "seg-btn active" : "seg-btn"}
            onClick={() => onChangeAuthMode("demo")}
          >
            Local Role Simulator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={uiAuthMode === "oidc"}
            className={uiAuthMode === "oidc" ? "seg-btn active" : "seg-btn"}
            onClick={() => onChangeAuthMode("oidc")}
          >
            OIDC Bearer JWT
          </button>
        </div>
      </div>
    </header>
  );
}
