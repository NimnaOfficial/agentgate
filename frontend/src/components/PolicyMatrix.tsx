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
    <section className="card policy-card" aria-label="Live Policy Matrix">
      <div className="section-head">
        <div>
          <h2>3. Live Policy Matrix &amp; Tool Registry</h2>
          <p className="section-desc">
            Authoritative rules loaded dynamically from <code className="inline-code">GET /api/v1/policies</code>.
          </p>
        </div>
        <span className="meta-chip mono">{policies.length} GOVERNED TOOLS</span>
      </div>

      {policies.length === 0 ? (
        <div className="empty-state">
          Policy registry unavailable — connect to the AgentGate backend to hydrate live tool policies.
        </div>
      ) : (
        <div className="policy-grid">
          {policies.map((policy) => {
            const prediction = predictOutcome(policy);
            return (
              <article key={policy.name} className={`policy-tile risk-${policy.riskLevel}`}>
                <div className="policy-tile-head">
                  <div>
                    <div className="policy-name mono">{policy.name}</div>
                    <div className="policy-display">{policy.displayName}</div>
                  </div>
                  <span className={`risk-badge risk-badge-${policy.riskLevel}`}>
                    {policy.riskLevel.toUpperCase()} RISK
                  </span>
                </div>

                <p className="policy-desc">{policy.description}</p>

                <div className="policy-reqs">
                  <div className="policy-req-row">
                    <span className="claims-key">Required Scope</span>
                    <span className="claim-pill pill-cyan mono">{policy.requiredScope}</span>
                  </div>
                  <div className="policy-req-row">
                    <span className="claims-key">Allowed Roles</span>
                    <div className="pill-group">
                      {policy.allowedRoles.map((role) => (
                        <span key={role} className="claim-pill pill-purple mono">
                          {role}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="policy-tile-foot">
                  <span
                    className={`predict-pill ${
                      prediction === "ALLOW"
                        ? "pred-allow"
                        : prediction === "DENY"
                          ? "pred-deny"
                          : "pred-auth"
                    }`}
                  >
                    {prediction === "ALLOW"
                      ? "Current identity: WILL ALLOW"
                      : prediction === "DENY"
                        ? "Current identity: WILL DENY (403)"
                        : "Unauthenticated: 401"}
                  </span>
                  <button
                    type="button"
                    className="btn-compact"
                    disabled={loading}
                    onClick={() => onQuickTest(policy)}
                  >
                    Test Tool
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
