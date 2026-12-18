interface DemoScenariosProps {
  loading: boolean;
  onRunScenario: (
    scenarioId: "zero-trust-401" | "privesc-403" | "authorized-200" | "quota-429"
  ) => void;
}

export function DemoScenarios({ loading, onRunScenario }: DemoScenariosProps) {
  return (
    <div className="scenario-strip" aria-label="One-Click Security Lifecycle Scenarios">
      <button
        type="button"
        className="scenario-btn sc-401"
        disabled={loading}
        onClick={() => onRunScenario("zero-trust-401")}
      >
        <div className="sc-top">
          <span className="sc-idx mono">01</span>
          <span className="badge b-401">401</span>
        </div>
        <span className="sc-title">Zero-Trust Gate</span>
        <span className="sc-desc">Anonymous caller halted at Auth Gate</span>
      </button>

      <button
        type="button"
        className="scenario-btn sc-403"
        disabled={loading}
        onClick={() => onRunScenario("privesc-403")}
      >
        <div className="sc-top">
          <span className="sc-idx mono">02</span>
          <span className="badge b-403">403</span>
        </div>
        <span className="sc-title">PrivEsc Block</span>
        <span className="sc-desc">Viewer denied on revoke_api_key</span>
      </button>

      <button
        type="button"
        className="scenario-btn sc-200"
        disabled={loading}
        onClick={() => onRunScenario("authorized-200")}
      >
        <div className="sc-top">
          <span className="sc-idx mono">03</span>
          <span className="badge b-200">200</span>
        </div>
        <span className="sc-title">Admin Execute</span>
        <span className="sc-desc">Verified admin revokes API key</span>
      </button>

      <button
        type="button"
        className="scenario-btn sc-429"
        disabled={loading}
        onClick={() => onRunScenario("quota-429")}
      >
        <div className="sc-top">
          <span className="sc-idx mono">04</span>
          <span className="badge b-429">429</span>
        </div>
        <span className="sc-title">Quota Burst</span>
        <span className="sc-desc">Rapid burst triggers Retry-After</span>
      </button>
    </div>
  );
}
