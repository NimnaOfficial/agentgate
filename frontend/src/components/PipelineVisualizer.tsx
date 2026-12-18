import type { ExecutionTrace } from "../types.ts";

interface PipelineVisualizerProps {
  trace: ExecutionTrace | null;
  loading: boolean;
}

type NodeState =
  | "idle"
  | "active"
  | "pass"
  | "fail-401"
  | "fail-429"
  | "fail-403"
  | "fail-400"
  | "skipped";

interface PipelineNode {
  step: string;
  label: string;
  detail: string;
  state: NodeState;
}

function computeNodes(trace: ExecutionTrace | null, loading: boolean): PipelineNode[] {
  if (loading) {
    return [
      { step: "01", label: "IDENTITY", detail: "Attaching", state: "pass" },
      { step: "02", label: "AUTH GATE", detail: "Verifying", state: "active" },
      { step: "03", label: "QUOTA", detail: "Checking", state: "active" },
      { step: "04", label: "POLICY", detail: "Evaluating", state: "active" },
      { step: "05", label: "EXECUTE", detail: "Standby", state: "idle" },
      { step: "06", label: "AUDIT LOG", detail: "Standby", state: "idle" }
    ];
  }

  if (!trace) {
    return [
      { step: "01", label: "IDENTITY", detail: "JWT / Role", state: "idle" },
      { step: "02", label: "AUTH GATE", detail: "Fail-closed", state: "idle" },
      { step: "03", label: "QUOTA", detail: "Sliding win", state: "idle" },
      { step: "04", label: "POLICY", detail: "Risk tiers", state: "idle" },
      { step: "05", label: "EXECUTE", detail: "Downstream", state: "idle" },
      { step: "06", label: "AUDIT LOG", detail: "Scoped", state: "idle" }
    ];
  }

  const code = trace.statusCode;

  if (code === 200) {
    return [
      { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "AUTH GATE", detail: "Verified", state: "pass" },
      {
        step: "03",
        label: "QUOTA",
        detail: trace.rateLimit ? `${trace.rateLimit.remaining}/${trace.rateLimit.limit} left` : "OK",
        state: "pass"
      },
      { step: "04", label: "POLICY", detail: "ALLOWED", state: "pass" },
      { step: "05", label: "EXECUTE", detail: trace.tool ?? "Done", state: "pass" },
      { step: "06", label: "AUDIT LOG", detail: "Recorded", state: "pass" }
    ];
  }

  if (code === 401 || code === 500) {
    return [
      { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "AUTH GATE", detail: code === 500 ? "FAIL 500" : "HALT 401", state: "fail-401" },
      { step: "03", label: "QUOTA", detail: "Bypassed", state: "skipped" },
      { step: "04", label: "POLICY", detail: "Bypassed", state: "skipped" },
      { step: "05", label: "EXECUTE", detail: "Blocked", state: "skipped" },
      { step: "06", label: "AUDIT LOG", detail: "Logged", state: "pass" }
    ];
  }

  if (code === 400) {
    return [
      { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "AUTH GATE", detail: "Verified", state: "pass" },
      { step: "03", label: "QUOTA", detail: "BAD 400", state: "fail-400" },
      { step: "04", label: "POLICY", detail: "Skipped", state: "skipped" },
      { step: "05", label: "EXECUTE", detail: "Blocked", state: "skipped" },
      { step: "06", label: "AUDIT LOG", detail: "Validation", state: "skipped" }
    ];
  }

  if (code === 429) {
    return [
      { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "AUTH GATE", detail: "Verified", state: "pass" },
      {
        step: "03",
        label: "QUOTA",
        detail: trace.rateLimit?.retryAfterSec ? `429 (${trace.rateLimit.retryAfterSec}s)` : "HALT 429",
        state: "fail-429"
      },
      { step: "04", label: "POLICY", detail: "Cut off", state: "skipped" },
      { step: "05", label: "EXECUTE", detail: "Protected", state: "skipped" },
      { step: "06", label: "AUDIT LOG", detail: "Logged", state: "pass" }
    ];
  }

  if (code === 403) {
    return [
      { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "pass" },
      { step: "02", label: "AUTH GATE", detail: "Verified", state: "pass" },
      {
        step: "03",
        label: "QUOTA",
        detail: trace.rateLimit ? `${trace.rateLimit.remaining}/${trace.rateLimit.limit} left` : "OK",
        state: "pass"
      },
      { step: "04", label: "POLICY", detail: "DENY 403", state: "fail-403" },
      { step: "05", label: "EXECUTE", detail: "Prevented", state: "skipped" },
      { step: "06", label: "AUDIT LOG", detail: "Logged", state: "pass" }
    ];
  }

  return [
    { step: "01", label: "IDENTITY", detail: trace.actorLabel, state: "fail-401" },
    { step: "02", label: "AUTH GATE", detail: "Offline", state: "skipped" },
    { step: "03", label: "QUOTA", detail: "—", state: "skipped" },
    { step: "04", label: "POLICY", detail: "—", state: "skipped" },
    { step: "05", label: "EXECUTE", detail: "—", state: "skipped" },
    { step: "06", label: "AUDIT LOG", detail: "—", state: "skipped" }
  ];
}

export function PipelineVisualizer({ trace, loading }: PipelineVisualizerProps) {
  const nodes = computeNodes(trace, loading);

  return (
    <section className="hud-panel pipeline-panel" aria-label="Policy Execution Pipeline">
      <div className="panel-head compact-head">
        <div className="panel-title-group">
          <span className="sec-index">P</span>
          <div>
            <h2>EXECUTION PIPELINE TRACE</h2>
          </div>
        </div>
        <div className="pipeline-meta mono">
          {trace?.scenarioLabel && <span className="metric-tag tag-cyan">{trace.scenarioLabel}</span>}
          {trace && <span className="metric-tag">{trace.latencyMs}ms</span>}
          {trace?.requestId && <span className="metric-tag">#{trace.requestId.slice(0, 8)}</span>}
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
              <div className="node-title mono">{node.label}</div>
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
