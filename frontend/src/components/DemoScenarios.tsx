interface DemoScenariosProps {
  loading: boolean;
  tourRunning: boolean;
  tourStep: number | null;
  onRunScenario: (
    scenarioId: "zero-trust-401" | "privesc-403" | "authorized-200" | "quota-429"
  ) => void;
  onToggleTour: () => void;
}

export function DemoScenarios({
  loading,
  tourRunning,
  tourStep,
  onRunScenario,
  onToggleTour
}: DemoScenariosProps) {
  return (
    <div className="scenario-wrap" aria-label="One-Click Security Lifecycle Scenarios">
      <div className="scenario-head mono">
        <span className="scenario-kicker">
          SECURITY LIFECYCLE SCENARIOS
          {tourRunning && tourStep !== null ? ` · AUTO-TOUR STEP ${tourStep}/4` : ""}
        </span>
        <button
          type="button"
          className={`btn-tour mono ${tourRunning ? "tour-active" : ""}`}
          disabled={loading && !tourRunning}
          onClick={onToggleTour}
          title="Automatically replay all 4 security scenarios in sequence"
        >
          {tourRunning ? "■ STOP TOUR" : "▶ RUN FULL TOUR"}
        </button>
      </div>

      <div className="scenario-strip">
        <button
          type="button"
          className={`scenario-btn sc-401 ${tourStep === 1 ? "sc-running" : ""}`}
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
          className={`scenario-btn sc-403 ${tourStep === 2 ? "sc-running" : ""}`}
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
          className={`scenario-btn sc-200 ${tourStep === 3 ? "sc-running" : ""}`}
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
          className={`scenario-btn sc-429 ${tourStep === 4 ? "sc-running" : ""}`}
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
    </div>
  );
}
