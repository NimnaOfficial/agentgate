import { useState } from "react";
import type { ExecutionTrace } from "../types.ts";
import { statusBadgeClass } from "../utils/status.ts";

interface PayloadInspectorProps {
  trace: ExecutionTrace | null;
  curlCommand: string;
  onNotify: (msg: string) => void;
}

export function PayloadInspector({ trace, curlCommand, onNotify }: PayloadInspectorProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"json" | "headers" | "curl">("json");

  const formattedJson = trace ? JSON.stringify(trace.body, null, 2) : null;
  const copySource = tab === "curl" ? curlCommand : formattedJson;

  async function handleCopy() {
    if (!copySource) return;
    try {
      await navigator.clipboard.writeText(copySource);
      setCopied(true);
      onNotify(tab === "curl" ? "cURL snippet copied to clipboard" : "Decision JSON copied to clipboard");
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
            <span className="panel-sub">VERDICT PAYLOAD · HEADERS · LIVE CURL</span>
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
            disabled={!copySource}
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
          <button
            type="button"
            className={tab === "curl" ? "mini-tab active" : "mini-tab"}
            onClick={() => setTab("curl")}
          >
            CURL
          </button>
        </div>
        {trace && (
          <span className="mono metric-tag">
            {trace.latencyMs}ms · {trace.actorLabel}
          </span>
        )}
      </div>

      {tab === "json" && (
        <pre className="code-block response-pre">
          {formattedJson ??
            "// Awaiting execution...\n// Trigger any one-click scenario, run the Auto-Tour, or press Ctrl+Enter in the Command Deck."}
        </pre>
      )}

      {tab === "headers" && (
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

      {tab === "curl" && (
        <pre className="code-block response-pre curl-pre">{curlCommand}</pre>
      )}
    </section>
  );
}
