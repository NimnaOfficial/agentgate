import { useState } from "react";
import type { ExecutionTrace } from "../types.ts";
import { statusBadgeClass } from "../utils/status.ts";

interface PayloadInspectorProps {
  trace: ExecutionTrace | null;
}

export function PayloadInspector({ trace }: PayloadInspectorProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"json" | "headers">("json");

  const formattedJson = trace ? JSON.stringify(trace.body, null, 2) : null;

  async function handleCopy() {
    if (!formattedJson) return;
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context
    }
  }

  return (
    <section className="hud-panel hud-corners inspector-card" aria-label="Decision Response Inspector">
      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">C</span>
          <div>
            <h2>DECISION TELEMETRY</h2>
            <span className="panel-sub">VERDICT PAYLOAD &amp; HTTP HEADERS</span>
          </div>
        </div>
        <div className="inspector-actions">
          {trace && (
            <span className={`badge ${statusBadgeClass(trace.statusCode)}`}>
              {trace.statusCode === 0 ? "OFFLINE" : `HTTP ${trace.statusCode}`}
            </span>
          )}
          <button
            type="button"
            className="btn-compact mono"
            disabled={!formattedJson}
            onClick={handleCopy}
          >
            {copied ? "COPIED" : "COPY"}
          </button>
        </div>
      </div>

      <div className="inspector-bar">
        <div className="jwt-tabs">
          <button
            type="button"
            className={tab === "json" ? "mini-tab active" : "mini-tab"}
            onClick={() => setTab("json")}
          >
            PAYLOAD JSON
          </button>
          <button
            type="button"
            className={tab === "headers" ? "mini-tab active" : "mini-tab"}
            onClick={() => setTab("headers")}
          >
            HEADERS
          </button>
        </div>
        {trace && (
          <span className="mono metric-tag">
            {trace.latencyMs}ms · {trace.actorLabel}
          </span>
        )}
      </div>

      {tab === "json" ? (
        <pre className="code-block response-pre">
          {formattedJson ??
            "// Awaiting execution...\n// Trigger any one-click scenario or execute a tool request to inspect the live gateway response."}
        </pre>
      ) : (
        <div className="headers-table mono">
          <div className="claims-row">
            <span className="claims-key">HTTP STATUS</span>
            <span>{trace ? (trace.statusCode === 0 ? "NETWORK_ERROR" : trace.statusCode) : "—"}</span>
          </div>
          <div className="claims-row">
            <span className="claims-key">X-REQUEST-ID</span>
            <span className="truncate-text" title={trace?.requestId ?? ""}>
              {trace?.requestId ?? "—"}
            </span>
          </div>
          <div className="claims-row">
            <span className="claims-key">X-RATELIMIT-LIMIT</span>
            <span>{trace?.rateLimit ? trace.rateLimit.limit : "—"}</span>
          </div>
          <div className="claims-row">
            <span className="claims-key">X-RATELIMIT-REMAINING</span>
            <span>{trace?.rateLimit ? trace.rateLimit.remaining : "—"}</span>
          </div>
          <div className="claims-row">
            <span className="claims-key">X-RATELIMIT-RESET</span>
            <span>{trace?.rateLimit?.resetEpochSec ?? "—"}</span>
          </div>
          <div className="claims-row">
            <span className="claims-key">RETRY-AFTER</span>
            <span className={trace?.rateLimit?.retryAfterSec ? "tone-purple" : ""}>
              {trace?.rateLimit?.retryAfterSec ? `${trace.rateLimit.retryAfterSec}s` : "—"}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
