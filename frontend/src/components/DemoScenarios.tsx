interface DemoScenariosProps {
  loading: boolean;
  onRunScenario: (scenarioId: "zero-trust-401" | "privesc-403" | "authorized-200" | "quota-429") => void;
}

export function DemoScenarios({ loading, onRunScenario }: DemoScenariosProps) {
  return (
    <section className="card scenarios-card" aria-label="One-Click Demo Story Scenarios">
      <div className="section-head">
        <div>
          <h2>One-Click Security Lifecycle Scenarios</h2>
          <p className="section-desc">
            Replay the four end-to-end Choreo Labs governance pillars in one click each.
          </p>
        </div>
        <span className="meta-chip">DEMO STORY RUNNER</span>
      </div>

      <div className="scenario-grid">
        <button
          type="button"
          className="scenario-btn sc-401"
          disabled={loading}
          onClick={() => onRunScenario("zero-trust-401")}
        >
          <div className="sc-top">
            <span className="sc-title">Zero-Trust Gate</span>
            <span className="badge b-401">401</span>
          </div>
          <span className="sc-desc">
            Unauthenticated call rejected at Auth Gate &amp; logged to audit trail.
          </span>
        </button>

        <button
          type="button"
          className="scenario-btn sc-403"
          disabled={loading}
          onClick={() => onRunScenario("privesc-403")}
        >
          <div className="sc-top">
            <span className="sc-title">Privilege Escalation Block</span>
            <span className="badge b-403">403</span>
          </div>
          <span className="sc-desc">
            <code className="inline-code">viewer</code> attempts high-risk <code className="inline-code">revoke_api_key</code> — denied by RBAC.
          </span>
        </button>

        <button
          type="button"
          className="scenario-btn sc-200"
          disabled={loading}
          onClick={() => onRunScenario("authorized-200")}
        >
          <div className="sc-top">
            <span className="sc-title">Authorized Execution</span>
            <span className="badge b-200">200</span>
          </div>
          <span className="sc-desc">
            <code className="inline-code">admin</code> revokes <code className="inline-code">auth-gateway</code> credential with full audit trace.
          </span>
        </button>

        <button
          type="button"
          className="scenario-btn sc-429"
          disabled={loading}
          onClick={() => onRunScenario("quota-429")}
        >
          <div className="sc-top">
            <span className="sc-title">Quota Protection Burst</span>
            <span className="badge b-429">429</span>
          </div>
          <span className="sc-desc">
            Fires a rapid burst exceeding subject quota to trigger <code className="inline-code">Retry-After</code>.
          </span>
        </button>
      </div>
    </section>
  );
}
