import type { ToolPolicy } from "../types.ts";

interface PolicyMatrixProps {
  policies: ToolPolicy[];
  activeRoles: string[];
  activeScopes: string[];
  isAuthenticated: boolean;
  loading: boolean;
  onQuickTest: (policy: ToolPolicy) => void;
}

export function PolicyMatrix({
  policies,
  activeRoles,
  activeScopes,
  isAuthenticated,
  loading,
  onQuickTest
}: PolicyMatrixProps) {
  function predictOutcome(policy: ToolPolicy): "ALLOW" | "DENY" | "AUTH" {
    if (!isAuthenticated) return "AUTH";
    const normalizedRoles = activeRoles.map((r) => {
      const lower = r.toLowerCase();
      return lower.includes("/") ? lower.slice(lower.lastIndexOf("/") + 1) : lower;
    });
    const hasRole = normalizedRoles.some((r) => policy.allowedRoles.includes(r));
    const hasScope = activeScopes.includes(policy.requiredScope);
    return hasRole || hasScope ? "ALLOW" : "DENY";
  }

  return (
    <section className="hud-panel hud-corners" aria-label="Live Policy Matrix">
      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">A</span>
          <div>
            <h2>LIVE POLICY REGISTRY</h2>
            <span className="panel-sub">HYDRATED FROM GET /API/V1/POLICIES</span>
          </div>
        </div>
        <span className="mono metric-tag">{policies.length} TOOLS</span>
      </div>

      {policies.length === 0 ? (
        <div className="empty-state mono">AWAITING POLICY CATALOG SYNC...</div>
      ) : (
        <div className="policy-list">
          {policies.map((policy) => {
            const prediction = predictOutcome(policy);
            return (
              <article key={policy.name} className={`policy-tile risk-${policy.riskLevel}`}>
                <div className="policy-tile-top">
                  <div className="policy-name-block">
                    <span className="policy-name mono">{policy.name}</span>
                    <span className={`risk-badge risk-badge-${policy.riskLevel}`}>
                      {policy.riskLevel.toUpperCase()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-exec mono"
                    disabled={loading}
                    onClick={() => onQuickTest(policy)}
                  >
                    EXEC ▶
                  </button>
                </div>

                <p className="policy-desc">{policy.description}</p>

                <div className="policy-meta-row">
                  <div className="pill-group-left">
                    <span className="claim-pill pill-cyan mono">{policy.requiredScope}</span>
                    {policy.allowedRoles.map((role) => (
                      <span key={role} className="claim-pill pill-purple mono">
                        {role}
                      </span>
                    ))}
                  </div>
                  <span
                    className={`predict-tag mono ${
                      prediction === "ALLOW"
                        ? "pred-allow"
                        : prediction === "DENY"
                          ? "pred-deny"
                          : "pred-auth"
                    }`}
                  >
                    {prediction === "ALLOW"
                      ? "✓ ALLOW"
                      : prediction === "DENY"
                        ? "✕ 403"
                        : "! 401"}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
