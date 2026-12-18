import type { ToolPolicy } from "../types.ts";

interface RequestWorkbenchProps {
  prompt: string;
  requestedTool: string;
  targetService: string;
  policies: ToolPolicy[];
  knownServices: string[];
  loading: boolean;
  rateLimitMax: number;
  onChangePrompt: (value: string) => void;
  onChangeRequestedTool: (value: string) => void;
  onChangeTargetService: (value: string) => void;
  onExecute: () => void;
  onBurst: () => void;
}

export function RequestWorkbench({
  prompt,
  requestedTool,
  targetService,
  policies,
  knownServices,
  loading,
  rateLimitMax,
  onChangePrompt,
  onChangeRequestedTool,
  onChangeTargetService,
  onExecute,
  onBurst
}: RequestWorkbenchProps) {
  const burstSize = Math.min(20, rateLimitMax + 2);

  return (
    <section className="hud-panel hud-corners workbench-panel" aria-label="Governed AI Tool Command Deck">
      <div className="panel-head compact-head">
        <div className="panel-title-group">
          <span className="sec-index">CMD</span>
          <div>
            <h2>AGENT TOOL COMMAND DECK</h2>
            <span className="panel-sub">DISPATCH INTENT THROUGH ZERO-TRUST GATE</span>
          </div>
        </div>
        <span className="mono metric-tag">POST /api/v1/agent/execute</span>
      </div>

      <div className="cmd-input-wrap">
        <label htmlFor="agent-prompt" className="field-label">
          AGENT PROMPT / INTENT
        </label>
        <textarea
          id="agent-prompt"
          rows={2}
          value={prompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !loading) {
              e.preventDefault();
              onExecute();
            }
          }}
          placeholder="Check edge-proxy service health · Fetch billing-api incident logs · Revoke auth-gateway API key (Ctrl+Enter to execute)"
        />
      </div>

      <div className="select-grid">
        <div>
          <label htmlFor="tool-select" className="field-label">
            TOOL OVERRIDE
          </label>
          <select
            id="tool-select"
            value={requestedTool}
            onChange={(e) => onChangeRequestedTool(e.target.value)}
          >
            <option value="">Auto-resolve from prompt</option>
            {policies.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.riskLevel.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="service-select" className="field-label">
            TARGET SERVICE
          </label>
          <select
            id="service-select"
            value={targetService}
            onChange={(e) => onChangeTargetService(e.target.value)}
          >
            <option value="">Auto-resolve from prompt</option>
            {knownServices.map((svc) => (
              <option key={svc} value={svc}>
                {svc}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="action-row">
        <button
          type="button"
          className="btn-primary mono"
          disabled={loading}
          onClick={onExecute}
        >
          {loading ? "EVALUATING POLICY GATE..." : "▶ EXECUTE VIA POLICY GATE"}
        </button>

        <button
          type="button"
          className="btn-secondary mono"
          disabled={loading}
          onClick={onBurst}
          title={`Fires up to ${burstSize} requests to trigger HTTP 429 rate limiting`}
        >
          BURST {burstSize}X (429)
        </button>
      </div>
    </section>
  );
}
