import type { AuditEvent, ExecutionTrace } from "../types.ts";

interface LatencyWaveformProps {
  events: AuditEvent[];
  history: ExecutionTrace[];
}

interface DataPoint {
  ms: number;
  statusCode: number;
  label: string;
}

function pointColor(code: number): string {
  if (code === 200) return "#10b981";
  if (code === 401) return "#f59e0b";
  if (code === 403) return "#f43f5e";
  if (code === 429) return "#a855f7";
  return "#22d3ee";
}

export function LatencyWaveform({ events, history }: LatencyWaveformProps) {
  const source: DataPoint[] =
    events.length > 0
      ? events
          .slice(0, 24)
          .reverse()
          .map((e) => ({ ms: e.latencyMs, statusCode: e.statusCode, label: e.tool }))
      : history
          .slice(0, 24)
          .reverse()
          .map((h) => ({ ms: h.latencyMs, statusCode: h.statusCode, label: h.tool ?? "req" }));

  const w = 340;
  const h = 112;
  const padX = 12;
  const padY = 14;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const maxMs = Math.max(2, ...source.map((p) => p.ms)) * 1.2;

  const coords = source.map((pt, i) => {
    const x =
      source.length === 1
        ? padX + plotW * 0.5
        : padX + (i / (source.length - 1)) * plotW;
    const y = padY + plotH - (Math.min(pt.ms, maxMs) / maxMs) * plotH;
    return { ...pt, x, y };
  });

  const linePath =
    coords.length > 1
      ? coords
          .map((c, idx) => {
            if (idx === 0) return `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
            const prev = coords[idx - 1];
            const cx = ((prev.x + c.x) * 0.5).toFixed(1);
            return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${c.y.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
          })
          .join(" ")
      : "";

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`
      : "";

  const p95 =
    source.length > 0
      ? [...source.map((s) => s.ms)].sort((a, b) => a - b)[
          Math.min(source.length - 1, Math.floor(source.length * 0.95))
        ]
      : null;

  return (
    <section className="hud-panel" aria-label="Gateway Latency Waveform">
      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">B</span>
          <div>
            <h2>EVALUATION LATENCY WAVEFORM</h2>
            <span className="panel-sub">REAL-TIME GATEWAY DECISION TIMING (MS)</span>
          </div>
        </div>
        <span className="mono metric-tag">
          P95: {p95 !== null ? `${p95}ms` : "—"}
        </span>
      </div>

      <div className="wave-wrap">
        <svg viewBox={`0 0 ${w} ${h}`} className="wave-svg" role="img" aria-label="Latency telemetry curve">
          <defs>
            <linearGradient id="waveArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(226, 232, 240, 0.28)" />
              <stop offset="100%" stopColor="rgba(226, 232, 240, 0.01)" />
            </linearGradient>
          </defs>

          {/* Horizontal calibration grid */}
          {[0, 0.33, 0.66, 1].map((t) => {
            const y = padY + t * plotH;
            return (
              <line
                key={t}
                x1={padX}
                y1={y}
                x2={w - padX}
                y2={y}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="2 4"
              />
            );
          })}

          {source.length === 0 ? (
            <text
              x={w / 2}
              y={h / 2 + 3}
              textAnchor="middle"
              fill="rgba(148,163,184,0.65)"
              fontSize="10"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              AWAITING LIVE TELEMETRY STREAM...
            </text>
          ) : (
            <>
              {areaPath && <path d={areaPath} fill="url(#waveArea)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="rgba(248, 250, 252, 0.85)"
                  strokeWidth="1.4"
                />
              )}
              {coords.map((pt, idx) => (
                <g key={idx}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3"
                    fill={pointColor(pt.statusCode)}
                    opacity="0.95"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="6"
                    fill={pointColor(pt.statusCode)}
                    opacity="0.18"
                  />
                </g>
              ))}
            </>
          )}
        </svg>
        <div className="wave-legend mono">
          <span><i className="sq sq-ok" />200</span>
          <span><i className="sq sq-warn" />401</span>
          <span><i className="sq sq-deny" />403</span>
          <span><i className="sq sq-rate" />429</span>
          <span className="wave-count">{source.length} SAMPLES</span>
        </div>
      </div>
    </section>
  );
}
