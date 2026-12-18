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
    <section className="card workbench-card">
      <div className="section-head">
        <div>
          <h2>2. Governed AI Tool Workbench</h2>
          <p className="section-desc">
            Dispatch an AI agent intent through the policy gate or explicitly pin a tool &amp; target service.
          </p>
        </div>
        <span className="meta-chip mono">POST /api/v1/agent/execute</span>
      </div>

      <label htmlFor="agent-prompt" className="field-label">
        Agent Intent / Natural Language Prompt
      </label>
      <textarea
        id="agent-prompt"
        rows={3}
        value={prompt}
        onChange={(e) => onChangePrompt(e.target.value)}
        placeholder="e.g., Check edge-proxy service health, Fetch billing-api incident logs, or Revoke auth-gateway API key"
      />

      <div className="select-grid">
        <div>
          <label htmlFor="tool-select" className="field-label">
            Tool Routing Override
          </label>
          <select
            id="tool-select"
            value={requestedTool}
            onChange={(e) => onChangeRequestedTool(e.target.value)}
          >
            <option value="">Auto-resolve from prompt intent</option>
            {policies.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.riskLevel.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="service-select" className="field-label">
            Target Downstream Service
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
          className="btn-primary"
          disabled={loading}
          onClick={onExecute}
        >
          {loading ? "Evaluating Policy Gate..." : "Execute via Policy Gate"}
        </button>

        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={onBurst}
          title={`Fires ${burstSize} sequential requests to trigger sliding-window 429 rate limiting`}
        >
          Burst {burstSize}x (429 Guard)
        </button>
      </div>
    </section>
  );
}
