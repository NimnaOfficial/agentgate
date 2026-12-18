import { useState } from "react";
import type { ExecutionTrace } from "../types.ts";
import { statusBadgeClass } from "../utils/status.ts";

interface PayloadInspectorProps {
  trace: ExecutionTrace | null;
}

export function PayloadInspector({ trace }: PayloadInspectorProps) {
  const [copied, setCopied] = useState(false);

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
    <section className="card inspector-card">
      <div className="section-head">
        <div>
          <h2>4. Policy Decision &amp; Response Inspector</h2>
          <p className="section-desc">
            Structured gateway verdict, downstream payload, and live HTTP telemetry headers.
          </p>
        </div>
        <div className="inspector-actions">
          {trace && (
            <span className={`badge ${statusBadgeClass(trace.statusCode)}`}>
              {trace.statusCode === 0 ? "NETWORK ERROR" : `HTTP ${trace.statusCode}`}
            </span>
          )}
          <button
            type="button"
            className="btn-compact"
            disabled={!formattedJson}
            onClick={handleCopy}
          >
            {copied ? "Copied!" : "Copy JSON"}
          </button>
        </div>
      </div>

      {trace && (
        <div className="telemetry-strip">
          <span className="header-chip mono">
            <strong>Latency:</strong> {trace.latencyMs} ms
          </span>
          {trace.requestId && (
            <span className="header-chip mono">
              <strong>X-Request-Id:</strong> {trace.requestId}
            </span>
          )}
          {trace.rateLimit && (
            <>
              <span className="header-chip mono">
                <strong>X-RateLimit-Limit:</strong> {trace.rateLimit.limit}
              </span>
              <span className="header-chip mono">
                <strong>X-RateLimit-Remaining:</strong> {trace.rateLimit.remaining}
              </span>
              {trace.rateLimit.retryAfterSec !== null && (
                <span className="header-chip header-chip-warn mono">
                  <strong>Retry-After:</strong> {trace.rateLimit.retryAfterSec}s
                </span>
              )}
            </>
          )}
        </div>
      )}

      <pre className="code-block response-pre">
        {formattedJson ??
          "Run any one-click scenario or execute a tool request above to inspect the live gateway decision payload."}
      </pre>
    </section>
  );
}
