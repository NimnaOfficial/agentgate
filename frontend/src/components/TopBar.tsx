import type { HealthResponse, UiAuthMode } from "../types.ts";

interface TopBarProps {
  apiBase: string;
  health: HealthResponse | null;
  backendOnline: boolean | null;
  uiAuthMode: UiAuthMode;
  totalAllow: number;
  total401: number;
  total403: number;
  total429: number;
  onChangeAuthMode: (mode: UiAuthMode) => void;
  onRefreshHealth: () => void;
}

export function TopBar({
  apiBase,
  health,
  backendOnline,
  uiAuthMode,
  totalAllow,
  total401,
  total403,
  total429,
  onChangeAuthMode,
  onRefreshHealth
}: TopBarProps) {
  return (
    <header className="hud-topbar">
      <div className="hud-brand">
        <div className="hud-logo-mark" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22" fill="none">
            <path
              d="M14 2L25 7V14.5C25 20.6 20.2 25.1 14 26.8C7.8 25.1 3 20.6 3 14.5V7L14 2Z"
              stroke="#F8FAFC"
              strokeWidth="1.6"
              fill="rgba(34, 211, 238, 0.1)"
            />
            <path
              d="M9.8 14.4L12.7 17.3L18.5 11"
              stroke="#22D3EE"
              strokeWidth="2.1"
              strokeLinecap="square"
            />
          </svg>
        </div>
        <div className="hud-brand-text">
          <div className="hud-brand-row">
            <span className="hud-kicker mono">ZERO-TRUST AI COMMAND LAB</span>
            <span className="hud-ver mono">v{health?.version ?? "1.0.0"}</span>
          </div>
          <div className="hud-title-row">
            <h1>AGENTGATE</h1>
            <span className="hud-subtitle-sep">//</span>
            <span className="hud-subtitle">POLICY-GATED AI AGENT &amp; IDENTITY GATEWAY</span>
          </div>
        </div>
      </div>

      {/* Inline DataV-inspired colored square telemetry ticker */}
      <div className="hud-ticker mono" aria-label="Live decision counters">
        <span className="ticker-item" title="Allowed (HTTP 200)">
          <i className="sq sq-ok" />
          <span>{String(totalAllow).padStart(4, "0")}</span>
        </span>
        <span className="ticker-item" title="Auth Gate Rejections (HTTP 401)">
          <i className="sq sq-warn" />
          <span>{String(total401).padStart(4, "0")}</span>
        </span>
        <span className="ticker-item" title="Policy Denials (HTTP 403)">
          <i className="sq sq-deny" />
          <span>{String(total403).padStart(4, "0")}</span>
        </span>
        <span className="ticker-item" title="Rate Limits (HTTP 429)">
          <i className="sq sq-rate" />
          <span>{String(total429).padStart(4, "0")}</span>
        </span>
        <span className="ticker-endpoint" title={apiBase}>
          <i className="sq sq-cyan" />
          <span>{apiBase.replace(/^https?:\/\//, "")}</span>
        </span>
      </div>

      <div className="hud-topbar-right">
        <div className="hud-status-group">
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
            title="Re-check GET /api/v1/health"
          >
            <span className="status-dot" />
            {backendOnline === true
              ? "GATEWAY ONLINE"
              : backendOnline === false
                ? "GATEWAY OFFLINE"
                : "SYNCING..."}
          </button>

          {health && (
            <span
              className={`mode-pill ${
                health.authMode === "oidc" ? "mode-oidc" : "mode-demo"
              }`}
            >
              SERVER: {health.authMode.toUpperCase()}
              {health.authMode === "oidc" &&
                (health.oidcConfigured ? " · JWKS" : " · FAIL-CLOSED")}
            </span>
          )}
        </div>

        <div className="hud-mode-switch" role="tablist" aria-label="Authentication Mode">
          <button
            type="button"
            role="tab"
            aria-selected={uiAuthMode === "demo"}
            className={uiAuthMode === "demo" ? "seg-btn active" : "seg-btn"}
            onClick={() => onChangeAuthMode("demo")}
          >
            LOCAL SIM
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={uiAuthMode === "oidc"}
            className={uiAuthMode === "oidc" ? "seg-btn active" : "seg-btn"}
            onClick={() => onChangeAuthMode("oidc")}
          >
            OIDC JWT
          </button>
        </div>
      </div>
    </header>
  );
}
