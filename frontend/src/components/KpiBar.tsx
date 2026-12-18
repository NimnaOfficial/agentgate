import type { AuditEvent, HealthResponse, RateLimitSnapshot } from "../types.ts";

interface KpiBarProps {
  events: AuditEvent[];
  localHistoryCount: number;
  localAllowCount: number;
  localDenyCount: number;
  localAuthRejectCount: number;
  localRateLimitCount: number;
  localAvgLatencyMs: number | null;
  rateLimit: RateLimitSnapshot | null;
  health: HealthResponse | null;
}

export function KpiBar({
  events,
  localHistoryCount,
  localAllowCount,
  localDenyCount,
  localAuthRejectCount,
  localRateLimitCount,
  localAvgLatencyMs,
  rateLimit,
  health
}: KpiBarProps) {
  // Prefer audit log metrics when available, blended with local session observations when unauthenticated
  const useAudit = events.length > 0;
  const total = useAudit ? events.length : localHistoryCount;
  const allowed = useAudit
    ? events.filter((e) => e.statusCode === 200).length
    : localAllowCount;
  const denied403 = useAudit
    ? events.filter((e) => e.statusCode === 403).length
    : localDenyCount;
  const auth401 = useAudit
    ? events.filter((e) => e.statusCode === 401).length
    : localAuthRejectCount;
  const rate429 = useAudit
    ? events.filter((e) => e.statusCode === 429).length
    : localRateLimitCount;

  const allowRate = total > 0 ? Math.round((allowed / total) * 100) : null;
  const avgLatency = useAudit
    ? Math.round(
        (events.reduce((sum, e) => sum + e.latencyMs, 0) / Math.max(1, events.length)) * 100
      ) / 100
    : localAvgLatencyMs;

  const limit = rateLimit?.limit ?? health?.rateLimit.max ?? 10;
  const remaining = rateLimit?.remaining ?? limit;
  const pct = Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, limit)) * 100)));
  const quotaTone = pct === 0 ? "danger" : pct <= 30 ? "warn" : "ok";

  return (
    <section className="kpi-grid" aria-label="Live Gateway Telemetry">
      <div className="kpi-card">
        <span className="kpi-label">Total Evaluations</span>
        <strong className="kpi-value">{total}</strong>
        <span className="kpi-sub">{useAudit ? "From audit feed" : "Session calls"}</span>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">Allow Rate</span>
        <strong className="kpi-value tone-ok">
          {allowRate !== null ? `${allowRate}%` : "—"}
        </strong>
        <span className="kpi-sub">{allowed} permitted (200)</span>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">Policy Denials</span>
        <strong className="kpi-value tone-deny">{denied403}</strong>
        <span className="kpi-sub">RBAC / Scope (403)</span>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">Auth Rejections</span>
        <strong className="kpi-value tone-warn">{auth401}</strong>
        <span className="kpi-sub">Zero-Trust Gate (401)</span>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">Rate Limits</span>
        <strong className="kpi-value tone-purple">{rate429}</strong>
        <span className="kpi-sub">Quota Guard (429)</span>
      </div>

      <div className="kpi-card">
        <span className="kpi-label">Avg Latency</span>
        <strong className="kpi-value tone-cyan">
          {avgLatency !== null ? `${avgLatency} ms` : "—"}
        </strong>
        <span className="kpi-sub">Policy evaluation</span>
      </div>

      <div className="kpi-card kpi-quota">
        <div className="kpi-quota-head">
          <span className="kpi-label">Subject Quota</span>
          <span className={`mono quota-readout tone-${quotaTone}`}>
            {remaining}/{limit}
          </span>
        </div>
        <div className="quota-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className={`quota-fill quota-${quotaTone}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="kpi-sub">
          {rateLimit?.retryAfterSec
            ? `Retry after ${rateLimit.retryAfterSec}s`
            : `Window: ${Math.round((health?.rateLimit.windowMs ?? 60_000) / 1000)}s sliding`}
        </span>
      </div>
    </section>
  );
}
