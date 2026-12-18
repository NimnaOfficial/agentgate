import type { ExecutionTrace } from "../types.ts";

interface PipelineVisualizerProps {
  trace: ExecutionTrace | null;
  loading: boolean;
}

type NodeState = "idle" | "active" | "pass" | "fail-401" | "fail-429" | "fail-403" | "fail-400" | "skipped";

interface PipelineNode {
  step: string;
  label: string;
  detail: string;
  state: NodeState;
}

function computeNodes(trace: ExecutionTrace | null, loading: boolean): PipelineNode[] {
  if (loading) {
    return [
      { step: "01", label: "Caller Identity", detail: "Attaching credentials", state: "pass" },
      { step: "02", label: "OIDC / Auth Gate", detail: "Verifying signature", state: "active" },
      { step: "03", label: "Quota Limiter", detail: "Checking window", state: "active" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Evaluating risk tier", state: "active" },
      { step: "05", label: "Tool Execution", detail: "Pending policy", state: "idle" },
      { step: "06", label: "Audit Trail", detail: "Recording event", state: "idle" }
    ];
  }

  if (!trace) {
    return [
      { step: "01", label: "Caller Identity", detail: "JWT or Demo Role", state: "idle" },
      { step: "02", label: "OIDC / Auth Gate", detail: "JWKS fail-closed", state: "idle" },
      { step: "03", label: "Quota Limiter", detail: "Per-subject window", state: "idle" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Low / Med / High", state: "idle" },
      { step: "05", label: "Tool Execution", detail: "Downstream service", state: "idle" },
      { step: "06", label: "Audit Trail", detail: "Identity-scoped log", state: "idle" }
    ];
  }

  const code = trace.statusCode;

  if (code === 200) {
    return [
      { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "OIDC / Auth Gate", detail: "Identity verified", state: "pass" },
      { step: "03", label: "Quota Limiter", detail: trace.rateLimit ? `${trace.rateLimit.remaining}/${trace.rateLimit.limit} left` : "Within quota", state: "pass" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Policy ALLOWED", state: "pass" },
      { step: "05", label: "Tool Execution", detail: trace.tool ?? "Executed", state: "pass" },
      { step: "06", label: "Audit Trail", detail: "Event persisted", state: "pass" }
    ];
  }

  if (code === 401 || code === 500) {
    return [
      { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "pass" },
      {
        step: "02",
        label: "OIDC / Auth Gate",
        detail: code === 500 ? "Fail-closed (500)" : "Blocked (401)",
        state: "fail-401"
      },
      { step: "03", label: "Quota Limiter", detail: "Not reached", state: "skipped" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Not reached", state: "skipped" },
      { step: "05", label: "Tool Execution", detail: "Blocked", state: "skipped" },
      { step: "06", label: "Audit Trail", detail: "Denial recorded", state: "pass" }
    ];
  }

  if (code === 400) {
    return [
      { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "OIDC / Auth Gate", detail: "Verified", state: "pass" },
      { step: "03", label: "Quota Limiter", detail: "Schema rejected (400)", state: "fail-400" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Not reached", state: "skipped" },
      { step: "05", label: "Tool Execution", detail: "Blocked", state: "skipped" },
      { step: "06", label: "Audit Trail", detail: "Validation error", state: "skipped" }
    ];
  }

  if (code === 429) {
    return [
      { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "OIDC / Auth Gate", detail: "Identity verified", state: "pass" },
      {
        step: "03",
        label: "Quota Limiter",
        detail: trace.rateLimit?.retryAfterSec
          ? `Throttled (${trace.rateLimit.retryAfterSec}s)`
          : "Throttled (429)",
        state: "fail-429"
      },
      { step: "04", label: "RBAC & Scope Policy", detail: "Short-circuited", state: "skipped" },
      { step: "05", label: "Tool Execution", detail: "Protected", state: "skipped" },
      { step: "06", label: "Audit Trail", detail: "Throttle logged", state: "pass" }
    ];
  }

  if (code === 403) {
    return [
      { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "OIDC / Auth Gate", detail: "Identity verified", state: "pass" },
      { step: "03", label: "Quota Limiter", detail: trace.rateLimit ? `${trace.rateLimit.remaining}/${trace.rateLimit.limit} left` : "Within quota", state: "pass" },
      { step: "04", label: "RBAC & Scope Policy", detail: "Denied (403)", state: "fail-403" },
      { step: "05", label: "Tool Execution", detail: "Execution prevented", state: "skipped" },
      { step: "06", label: "Audit Trail", detail: "Denial recorded", state: "pass" }
    ];
  }

  return [
    { step: "01", label: "Caller Identity", detail: trace.actorLabel, state: "fail-401" },
    { step: "02", label: "OIDC / Auth Gate", detail: "Gateway unreachable", state: "skipped" },
    { step: "03", label: "Quota Limiter", detail: "—", state: "skipped" },
    { step: "04", label: "RBAC & Scope Policy", detail: "—", state: "skipped" },
    { step: "05", label: "Tool Execution", detail: "—", state: "skipped" },
    { step: "06", label: "Audit Trail", detail: "—", state: "skipped" }
  ];
}

export function PipelineVisualizer({ trace, loading }: PipelineVisualizerProps) {
  const nodes = computeNodes(trace, loading);

  return (
    <section className="card pipeline-card" aria-label="Policy Execution Pipeline">
      <div className="section-head">
        <div>
          <h2>Policy Execution Pipeline</h2>
          <p className="section-desc">
            Every AI tool invocation traverses identity verification, quota enforcement, and risk-tiered policy governance before touching downstream systems.
          </p>
        </div>
        <div className="pipeline-meta">
          {trace?.scenarioLabel && (
            <span className="meta-chip meta-accent">{trace.scenarioLabel}</span>
          )}
          {trace && (
            <>
              <span className="meta-chip mono">{trace.latencyMs} ms</span>
              {trace.requestId && (
                <span className="meta-chip mono" title="X-Request-Id">
                  req:{trace.requestId.slice(0, 8)}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="pipeline-track">
        {nodes.map((node, index) => (
          <div key={node.step} className="pipeline-segment">
            <div className={`pipeline-node node-${node.state}`}>
              <div className="node-top">
                <span className="node-step mono">{node.step}</span>
                <span className="node-indicator" />
              </div>
              <div className="node-title">{node.label}</div>
              <div className="node-detail mono">{node.detail}</div>
            </div>
            {index < nodes.length - 1 && (
              <div
                className={`pipeline-connector ${
                  node.state === "pass"
                    ? "conn-pass"
                    : node.state.startsWith("fail-")
                      ? "conn-halt"
                      : node.state === "active"
                        ? "conn-active"
                        : ""
                }`}
                aria-hidden="true"
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
