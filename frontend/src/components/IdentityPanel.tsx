import { useEffect, useState } from "react";
import type { DemoRole, HealthResponse, UiAuthMode } from "../types.ts";
import { formatExpiryCountdown, inspectJwt } from "../utils/jwt.ts";

interface IdentityPanelProps {
  uiAuthMode: UiAuthMode;
  demoRole: DemoRole;
  bearerToken: string;
  health: HealthResponse | null;
  backendOnline: boolean | null;
  onChangeDemoRole: (role: DemoRole) => void;
  onChangeBearerToken: (token: string) => void;
}

const DEMO_PROFILES: Record<
  DemoRole,
  { label: string; sub: string; scopes: string[]; summary: string }
> = {
  none: {
    label: "anonymous",
    sub: "no credentials",
    scopes: [],
    summary: "No credentials sent — blocked at Auth Gate (401)"
  },
  viewer: {
    label: "viewer",
    sub: "demo-viewer",
    scopes: ["agent:read"],
    summary: "Low-risk read telemetry only; self-scoped audit"
  },
  operator: {
    label: "operator",
    sub: "demo-operator",
    scopes: ["agent:read", "logs:read"],
    summary: "Low + medium-risk incident diagnostics; self-scoped audit"
  },
  admin: {
    label: "admin",
    sub: "demo-admin",
    scopes: ["agent:read", "logs:read", "admin:revoke"],
    summary: "Full high-risk tool governance + org-wide audit feed"
  }
};

export function IdentityPanel({
  uiAuthMode,
  demoRole,
  bearerToken,
  health,
  backendOnline,
  onChangeDemoRole,
  onChangeBearerToken
}: IdentityPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [jwtTab, setJwtTab] = useState<"claims" | "payload" | "header">("claims");

  const decoded = uiAuthMode === "oidc" ? inspectJwt(bearerToken) : null;

  useEffect(() => {
    if (!decoded?.validFormat || decoded.exp === null) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [decoded?.validFormat, decoded?.exp]);

  const expiry = decoded?.validFormat ? formatExpiryCountdown(decoded.exp, nowMs) : null;
  const activeDemo = DEMO_PROFILES[demoRole];

  const modeMismatch =
    health &&
    ((uiAuthMode === "demo" && health.authMode === "oidc") ||
      (uiAuthMode === "oidc" && health.authMode === "demo" && !health.oidcConfigured));

  return (
    <section className="card identity-card">
      <div className="section-head">
        <div>
          <h2>1. Caller Identity &amp; Claims</h2>
          <p className="section-desc">
            {uiAuthMode === "demo"
              ? "Simulates caller personas via X-Demo-Role when backend runs opt-in AUTH_MODE=demo."
              : "Cryptographically verified against Choreo IAM / Asgardeo OIDC JWKS on the backend."}
          </p>
        </div>
        <span className={`meta-chip ${uiAuthMode === "oidc" ? "meta-ok" : "meta-warn"}`}>
          {uiAuthMode === "oidc" ? "OIDC ZERO-TRUST" : "LOCAL SIMULATOR"}
        </span>
      </div>

      {backendOnline === false && (
        <div className="alert-banner alert-danger">
          <strong>Backend Unreachable:</strong> Cannot connect to gateway health endpoint. Start the backend server (<code className="inline-code">npm run dev</code> in <code className="inline-code">backend/</code>).
        </div>
      )}

      {modeMismatch && (
        <div className="alert-banner alert-warn">
          {uiAuthMode === "demo" ? (
            <>
              <strong>Zero-Trust Active on Server:</strong> Backend is running{" "}
              <code className="inline-code">AUTH_MODE=oidc</code>.{" "}
              <code className="inline-code">X-Demo-Role</code> headers are strictly ignored and will return{" "}
              <code className="inline-code">401</code>. Switch to <strong>OIDC Bearer JWT</strong>.
            </>
          ) : (
            <>
              <strong>OIDC JWKS Not Configured:</strong> Backend is in{" "}
              <code className="inline-code">AUTH_MODE=demo</code> without{" "}
              <code className="inline-code">OIDC_JWKS_URI</code>. Sending a Bearer JWT will fail closed with{" "}
              <code className="inline-code">500 OIDC_NOT_CONFIGURED</code> until JWKS is configured.
            </>
          )}
        </div>
      )}

      {uiAuthMode === "demo" ? (
        <div className="demo-identity-body">
          <div className="role-grid">
            {(["none", "viewer", "operator", "admin"] as DemoRole[]).map((role) => (
              <button
                key={role}
                type="button"
                className={`role-card ${demoRole === role ? "active" : ""}`}
                onClick={() => onChangeDemoRole(role)}
              >
                <div className="role-card-head">
                  <span className="role-name">{DEMO_PROFILES[role].label}</span>
                  <span className="role-radio" />
                </div>
                <span className="role-sub mono">{DEMO_PROFILES[role].sub}</span>
              </button>
            ))}
          </div>

          <div className="claims-box">
            <div className="claims-row">
              <span className="claims-key">Effective Subject</span>
              <span className="mono">{activeDemo.sub}</span>
            </div>
            <div className="claims-row">
              <span className="claims-key">Granted Scopes</span>
              <div className="pill-group">
                {activeDemo.scopes.length > 0 ? (
                  activeDemo.scopes.map((s) => (
                    <span key={s} className="claim-pill pill-cyan mono">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="muted">none</span>
                )}
              </div>
            </div>
            <div className="claims-summary">{activeDemo.summary}</div>
          </div>
        </div>
      ) : (
        <div className="oidc-identity-body">
          <div className="input-label-row">
            <label htmlFor="jwt-input" className="field-label">
              OIDC Access Token (Bearer JWT)
            </label>
            {bearerToken && (
              <button
                type="button"
                className="ghost-btn"
                onClick={() => onChangeBearerToken("")}
              >
                Clear Token
              </button>
            )}
          </div>
          <textarea
            id="jwt-input"
            rows={3}
            value={bearerToken}
            onChange={(e) => onChangeBearerToken(e.target.value)}
            placeholder="Paste an RS256 access JWT issued by Choreo IAM / Asgardeo (eyJhbGciOiJSUzI1NiIs...)"
            spellCheck={false}
          />

          {decoded && !decoded.validFormat && (
            <div className="alert-banner alert-danger" style={{ marginTop: 10 }}>
              <strong>Malformed JWT:</strong> Expected a 3-segment compact JWS (<code className="inline-code">header.payload.signature</code>).
            </div>
          )}

          {decoded?.validFormat && (
            <div className="jwt-inspector">
              <div className="jwt-inspector-bar">
                <div className="jwt-tabs">
                  <button
                    type="button"
                    className={jwtTab === "claims" ? "mini-tab active" : "mini-tab"}
                    onClick={() => setJwtTab("claims")}
                  >
                    Claims
                  </button>
                  <button
                    type="button"
                    className={jwtTab === "header" ? "mini-tab active" : "mini-tab"}
                    onClick={() => setJwtTab("header")}
                  >
                    Header
                  </button>
                  <button
                    type="button"
                    className={jwtTab === "payload" ? "mini-tab active" : "mini-tab"}
                    onClick={() => setJwtTab("payload")}
                  >
                    Raw Payload
                  </button>
                </div>

                {expiry && (
                  <span
                    className={`badge ${
                      expiry.status === "VALID"
                        ? "b-200"
                        : expiry.status === "EXPIRED"
                          ? "b-403"
                          : "b-401"
                    }`}
                  >
                    {expiry.label}
                  </span>
                )}
              </div>

              {jwtTab === "claims" && (
                <div className="claims-box">
                  <div className="claims-row">
                    <span className="claims-key">Subject (sub)</span>
                    <span className="mono">{decoded.sub ?? "—"}</span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">Issuer (iss)</span>
                    <span className="mono truncate-text" title={decoded.iss ?? ""}>
                      {decoded.iss ?? "—"}
                    </span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">Algorithm / KID</span>
                    <span className="mono">
                      {String(decoded.header?.alg ?? "—")}
                      {decoded.header?.kid ? ` · ${String(decoded.header.kid)}` : ""}
                    </span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">Mapped Roles</span>
                    <div className="pill-group">
                      {decoded.roles.length > 0 ? (
                        decoded.roles.map((r) => (
                          <span key={r} className="claim-pill pill-purple mono">
                            {r}
                          </span>
                        ))
                      ) : (
                        <span className="muted">none</span>
                      )}
                    </div>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">Granted Scopes</span>
                    <div className="pill-group">
                      {decoded.scopes.length > 0 ? (
                        decoded.scopes.map((s) => (
                          <span key={s} className="claim-pill pill-cyan mono">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="muted">none</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {jwtTab === "header" && (
                <pre className="code-block">
                  {JSON.stringify(decoded.header, null, 2)}
                </pre>
              )}

              {jwtTab === "payload" && (
                <pre className="code-block">
                  {JSON.stringify(decoded.payload, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
