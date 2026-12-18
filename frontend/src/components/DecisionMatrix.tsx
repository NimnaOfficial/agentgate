import type { AuditEvent, ExecutionTrace } from "../types.ts";

interface DecisionMatrixProps {
  events: AuditEvent[];
  history: ExecutionTrace[];
}

const ROWS = [
  { key: "get_service_health", label: "HEALTH" },
  { key: "query_incident_logs", label: "LOGS" },
  { key: "revoke_api_key", label: "REVOKE" },
  { key: "auth_gate", label: "AUTH" }
] as const;

const COLS = [
  { code: 200, label: "200", color: "16, 185, 129" },
  { code: 401, label: "401", color: "245, 158, 11" },
  { code: 403, label: "403", color: "244, 63, 94" },
  { code: 429, label: "429", color: "168, 85, 247" }
] as const;

export function DecisionMatrix({ events, history }: DecisionMatrixProps) {
  const source =
    events.length > 0
      ? events.map((e) => ({ tool: e.tool, statusCode: e.statusCode }))
      : history.map((h) => ({
          tool: h.statusCode === 401 ? "auth_gate" : (h.tool ?? "get_service_health"),
          statusCode: h.statusCode
        }));

  const counts = new Map<string, number>();
  let maxCount = 1;

  for (const item of source) {
    const key = `${item.tool}:${item.statusCode}`;
    const next = (counts.get(key) ?? 0) + 1;
    counts.set(key, next);
    if (next > maxCount) maxCount = next;
  }

  return (
    <section className="hud-panel" aria-label="Decision Density Heatmap">
      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">E</span>
          <div>
            <h2>DECISION DENSITY MATRIX</h2>
            <span className="panel-sub">TOOL × HTTP VERDICT SIGNAL INTENSITY</span>
          </div>
        </div>
        <span className="mono metric-tag">{source.length} EVENTS</span>
      </div>

      <div className="heatmap-grid mono">
        <div className="hm-corner" />
        {COLS.map((c) => (
          <div key={c.code} className="hm-col-head">
            {c.label}
          </div>
        ))}

        {ROWS.map((row) => (
          <div key={row.key} className="hm-row-contents">
            <div className="hm-row-label">{row.label}</div>
            {COLS.map((col) => {
              const count = counts.get(`${row.key}:${col.code}`) ?? 0;
              const intensity = count > 0 ? 0.35 + (count / maxCount) * 0.65 : 0;
              const dotSize = count > 0 ? 7 + Math.min(11, Math.round((count / maxCount) * 10)) : 4;
              return (
                <div
                  key={col.code}
                  className="hm-cell"
                  title={`${row.key} · HTTP ${col.code}: ${count}`}
                >
                  <span
                    className="hm-dot"
                    style={{
                      width: `${dotSize}px`,
                      height: `${dotSize}px`,
                      background:
                        count > 0
                          ? `rgba(${col.color}, ${intensity.toFixed(2)})`
                          : "rgba(255, 255, 255, 0.14)",
                      boxShadow:
                        count > 0
                          ? `0 0 ${8 + Math.round(intensity * 14)}px rgba(${col.color}, ${(intensity * 0.9).toFixed(2)})`
                          : "none"
                    }}
                  />
                  {count > 0 && <span className="hm-val">{count}</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
