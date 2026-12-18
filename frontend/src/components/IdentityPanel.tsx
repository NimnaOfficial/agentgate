import { useEffect, useState } from "react";
import type { DemoRole, HealthResponse, RateLimitSnapshot, UiAuthMode } from "../types.ts";
import type { ChoreoOidcConfig } from "../utils/choreoAuth.ts";
import { formatExpiryCountdown, inspectJwt } from "../utils/jwt.ts";

interface IdentityPanelProps {
  uiAuthMode: UiAuthMode;
  demoRole: DemoRole;
  bearerToken: string;
  health: HealthResponse | null;
  backendOnline: boolean | null;
  rateLimit: RateLimitSnapshot | null;
  choreoConfig: ChoreoOidcConfig;
  choreoSignedIn: boolean;
  choreoBusy: boolean;
  choreoError: string | null;
  onChangeDemoRole: (role: DemoRole) => void;
  onChangeBearerToken: (token: string) => void;
  onChoreoSignIn: () => void;
  onChoreoSignOut: () => void;
}

const DEMO_PROFILES: Record<
  DemoRole,
  { label: string; code: string; sub: string; scopes: string[]; clearance: string; summary: string }
> = {
  none: {
    label: "Anonymous",
    code: "LVL-0",
    sub: "anonymous",
    scopes: [],
    clearance: "UNVERIFIED",
    summary: "No credentials attached — halted at Auth Gate (HTTP 401)."
  },
  viewer: {
    label: "Viewer",
    code: "LVL-1",
    sub: "demo-viewer",
    scopes: ["agent:read"],
    clearance: "LOW RISK",
    summary: "Read-only service telemetry; self-scoped audit visibility."
  },
  operator: {
    label: "Operator",
    code: "LVL-2",
    sub: "demo-operator",
    scopes: ["agent:read", "logs:read"],
    clearance: "MED RISK",
    summary: "Health + incident diagnostics; blocked on destructive high-risk tools."
  },
  admin: {
    label: "Admin",
    code: "LVL-3",
    sub: "demo-admin",
    scopes: ["agent:read", "logs:read", "admin:revoke"],
    clearance: "HIGH RISK",
    summary: "Full privileged tool execution + organization-wide audit feed."
  }
};

function createSampleJwt(): string {
  const b64u = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const nowSec = Math.floor(Date.now() / 1000);
  return [
    b64u({ alg: "RS256", typ: "JWT", kid: "asgardeo-demo-key-01" }),
    b64u({
      sub: "ops-engineer@hyperii.io",
      email: "ops-engineer@hyperii.io",
      iss: "https://api.asgardeo.io/t/hyperii/oauth2/token",
      aud: "agentgate-api",
      groups: ["Application/operator"],
      scope: "openid agent:read logs:read",
      iat: nowSec,
      exp: nowSec + 900
    }),
    "unsigned_sample_signature_fails_closed_at_jwks_gate"
  ].join(".");
}

export function IdentityPanel({
  uiAuthMode,
  demoRole,
  bearerToken,
  health,
  backendOnline,
  rateLimit,
  choreoConfig,
  choreoSignedIn,
  choreoBusy,
  choreoError,
  onChangeDemoRole,
  onChangeBearerToken,
  onChoreoSignIn,
  onChoreoSignOut
}: IdentityPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [jwtTab, setJwtTab] = useState<"claims" | "header" | "payload">("claims");
  const [revealToken, setRevealToken] = useState(false);

  const decoded = uiAuthMode === "oidc" ? inspectJwt(bearerToken) : null;
  const shouldMaskToken = choreoSignedIn && !revealToken && bearerToken.trim().length > 0;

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

  const quotaRemaining = rateLimit?.remaining ?? health?.rateLimit.max ?? 10;
  const quotaMax = rateLimit?.limit ?? health?.rateLimit.max ?? 10;

  return (
    <section className="hud-panel hud-corners" aria-label="Caller Identity Dossier">
      {/* Early Warning / Security Posture Dual Beacons (inspired by DataV top-right warning row) */}
      <div className="beacon-row">
        <div className="beacon-item">
          <span className={`beacon-ring ${health?.authMode === "oidc" ? "ring-cyan" : "ring-warn"}`}>
            <i />
          </span>
          <div>
            <div className="beacon-title">AUTH GATE</div>
            <div className="beacon-sub mono">
              {health?.authMode === "oidc" ? "OIDC FAIL-CLOSED" : "DEMO SIMULATOR"}
            </div>
          </div>
        </div>

        <div className="beacon-item">
          <span className={`beacon-ring ${quotaRemaining === 0 ? "ring-deny" : "ring-ok"}`}>
            <i />
          </span>
          <div>
            <div className="beacon-title">QUOTA GUARD</div>
            <div className="beacon-sub mono">
              {quotaRemaining}/{quotaMax} REMAINING
            </div>
          </div>
        </div>
      </div>

      <div className="hud-divider" />

      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">ID</span>
          <div>
            <h2>CALLER IDENTITY DOSSIER</h2>
            <span className="panel-sub">
              {uiAuthMode === "demo"
                ? "X-DEMO-ROLE PERSONA SIMULATOR"
                : "CHOREO IAM / ASGARDEO OIDC JWT"}
            </span>
          </div>
        </div>
        <span className={`mono metric-tag ${uiAuthMode === "oidc" ? "tag-cyan" : "tag-warn"}`}>
          {uiAuthMode === "oidc" ? "ZERO-TRUST" : activeDemo.clearance}
        </span>
      </div>

      {backendOnline === false && (
        <div className="alert-banner alert-danger">
          <strong>GATEWAY OFFLINE:</strong> Start backend (<code className="inline-code">npm run dev</code> in <code className="inline-code">backend/</code>).
        </div>
      )}

      {modeMismatch && (
        <div className="alert-banner alert-warn">
          {uiAuthMode === "demo" ? (
            <>
              <strong>SERVER ENFORCES OIDC:</strong> Backend runs <code className="inline-code">AUTH_MODE=oidc</code>.{" "}
              <code className="inline-code">X-Demo-Role</code> will be rejected with <code className="inline-code">401</code>.
            </>
          ) : (
            <>
              <strong>JWKS UNCONFIGURED:</strong> Backend is in <code className="inline-code">AUTH_MODE=demo</code> without{" "}
              <code className="inline-code">OIDC_JWKS_URI</code> (Bearer tokens fail closed with <code className="inline-code">500</code>).
            </>
          )}
        </div>
      )}

      {uiAuthMode === "demo" ? (
        <div className="identity-body">
          <div className="role-grid">
            {(["none", "viewer", "operator", "admin"] as DemoRole[]).map((role) => {
              const p = DEMO_PROFILES[role];
              return (
                <button
                  key={role}
                  type="button"
                  className={`role-card ${demoRole === role ? "active" : ""}`}
                  onClick={() => onChangeDemoRole(role)}
                >
                  <div className="role-card-head">
                    <span className="role-code mono">{p.code}</span>
                    <span className="role-radio" />
                  </div>
                  <span className="role-name">{p.label}</span>
                  <span className="role-sub mono">{p.sub}</span>
                </button>
              );
            })}
          </div>

          <div className="dossier-box">
            <div className="dossier-avatar mono" aria-hidden="true">
              <span>{activeDemo.code}</span>
              <small>{activeDemo.clearance}</small>
            </div>
            <div className="dossier-meta">
              <div className="dossier-line">
                <span className="dk">SUB</span>
                <span className="dv mono">{activeDemo.sub}</span>
              </div>
              <div className="dossier-line">
                <span className="dk">SCOPES</span>
                <div className="pill-group">
                  {activeDemo.scopes.length > 0 ? (
                    activeDemo.scopes.map((s) => (
                      <span key={s} className="claim-pill pill-cyan mono">
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="muted mono">NONE</span>
                  )}
                </div>
              </div>
              <p className="dossier-note">{activeDemo.summary}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="oidc-body">
          <div className="choreo-sso-bar">
            <div className="choreo-sso-info">
              <span className="choreo-sso-title mono">CHOREO IAM · THUNDERID PKCE</span>
              <span className="choreo-sso-sub mono">
                {choreoSignedIn
                  ? "LIVE ACCESS TOKEN LOADED"
                  : choreoConfig.configured
                    ? `ISSUER: ${choreoConfig.baseUrl.replace(/^https?:\/\//, "")}`
                    : `MISSING: ${choreoConfig.missingVars.join(", ")}`}
              </span>
            </div>
            <div className="choreo-sso-actions">
              {choreoSignedIn ? (
                <button
                  type="button"
                  className="btn-choreo-signout mono"
                  disabled={choreoBusy}
                  onClick={onChoreoSignOut}
                >
                  {choreoBusy ? "SIGNING OUT..." : "SIGN OUT"}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-choreo-signin mono"
                  disabled={!choreoConfig.configured || choreoBusy}
                  onClick={onChoreoSignIn}
                  title={
                    choreoConfig.configured
                      ? `Authenticate via Choreo IAM PKCE (${choreoConfig.clientId})`
                      : `Configure ${choreoConfig.missingVars.join(" and ")} to enable Choreo IAM Sign-In`
                  }
                >
                  {choreoBusy ? "REDIRECTING..." : "SIGN IN WITH CHOREO IAM"}
                </button>
              )}
            </div>
          </div>

          {choreoError && (
            <div className="alert-banner alert-danger" style={{ marginBottom: 8 }}>
              <strong>CHOREO OIDC ERROR:</strong> {choreoError}
            </div>
          )}

          <div className="input-label-row">
            <label htmlFor="jwt-input" className="field-label">
              OIDC BEARER ACCESS TOKEN
            </label>
            <div className="jwt-input-actions">
              {choreoSignedIn && bearerToken && (
                <button
                  type="button"
                  className="ghost-btn-cyan mono"
                  onClick={() => setRevealToken((prev) => !prev)}
                  title="Mask raw JWT during screen recordings while keeping decoded claims visible"
                >
                  {revealToken ? "[MASK TOKEN]" : "[REVEAL TOKEN]"}
                </button>
              )}
              {!choreoSignedIn && (
                <button
                  type="button"
                  className="ghost-btn-cyan mono"
                  onClick={() => onChangeBearerToken(createSampleJwt())}
                  title="Loads an unsigned Choreo IAM/Asgardeo-shaped JWT to inspect claims and verify fail-closed rejection"
                >
                  [LOAD SAMPLE JWT]
                </button>
              )}
              {bearerToken && (
                <button
                  type="button"
                  className="ghost-btn mono"
                  onClick={() => {
                    setRevealToken(false);
                    onChangeBearerToken("");
                  }}
                >
                  [CLEAR]
                </button>
              )}
            </div>
          </div>
          {shouldMaskToken ? (
            <div className="masked-token-box mono" aria-label="Masked Bearer JWT">
              <span>{bearerToken.slice(0, 18)}•••••••••••••••••••••••••••• [MASKED FOR SCREEN SAFETY]</span>
            </div>
          ) : (
            <textarea
              id="jwt-input"
              rows={3}
              value={bearerToken}
              onChange={(e) => onChangeBearerToken(e.target.value)}
              placeholder="Paste RS256 access JWT issued by Choreo IAM / Asgardeo (eyJhbGciOiJSUzI1NiIs...)"
              spellCheck={false}
            />
          )}

          {decoded && !decoded.validFormat && (
            <div className="alert-banner alert-danger" style={{ marginTop: 8 }}>
              <strong>MALFORMED JWT:</strong> Expected 3-segment compact JWS (<code className="inline-code">header.payload.signature</code>).
            </div>
          )}

          {decoded?.validFormat && (
            <div className="jwt-inspector">
              <div className="jwt-inspector-bar">
                <div className="jwt-tabs">
                  {(["claims", "header", "payload"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      className={jwtTab === tab ? "mini-tab active" : "mini-tab"}
                      onClick={() => setJwtTab(tab)}
                    >
                      {tab.toUpperCase()}
                    </button>
                  ))}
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
                    <span className="claims-key">SUB</span>
                    <span className="mono">{decoded.sub ?? "—"}</span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">ISS</span>
                    <span className="mono truncate-text" title={decoded.iss ?? ""}>
                      {decoded.iss ?? "—"}
                    </span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">ALG / KID</span>
                    <span className="mono">
                      {String(decoded.header?.alg ?? "—")}
                      {decoded.header?.kid ? ` · ${String(decoded.header.kid)}` : ""}
                    </span>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">ROLES</span>
                    <div className="pill-group">
                      {decoded.roles.length > 0 ? (
                        decoded.roles.map((r) => (
                          <span key={r} className="claim-pill pill-purple mono">
                            {r}
                          </span>
                        ))
                      ) : (
                        <span className="muted mono">NONE</span>
                      )}
                    </div>
                  </div>
                  <div className="claims-row">
                    <span className="claims-key">SCOPES</span>
                    <div className="pill-group">
                      {decoded.scopes.length > 0 ? (
                        decoded.scopes.map((s) => (
                          <span key={s} className="claim-pill pill-cyan mono">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="muted mono">NONE</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {jwtTab === "header" && (
                <pre className="code-block">{JSON.stringify(decoded.header, null, 2)}</pre>
              )}

              {jwtTab === "payload" && (
                <pre className="code-block">{JSON.stringify(decoded.payload, null, 2)}</pre>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
