import { useEffect, useState } from "react";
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

  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (!rateLimit?.resetEpochSec) return;
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [rateLimit?.resetEpochSec]);

  const limit = rateLimit?.limit ?? health?.rateLimit.max ?? 10;
  const resetRemainingSec =
    rateLimit?.resetEpochSec ? Math.max(0, rateLimit.resetEpochSec - nowSec) : null;
  const remaining =
    resetRemainingSec === 0 ? limit : (rateLimit?.remaining ?? limit);
  const pct = Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, limit)) * 100)));
  const quotaTone = pct === 0 ? "danger" : pct <= 30 ? "warn" : "ok";

  return (
    <section className="hud-kpi-strip" aria-label="Live Gateway Telemetry">
      <div className="kpi-cell">
        <span className="kpi-label">EVALUATIONS</span>
        <strong className="kpi-value mono">{total}</strong>
        <span className="kpi-sub">{useAudit ? "Audit stream" : "Session calls"}</span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">ALLOW RATE</span>
        <strong className="kpi-value mono tone-ok">
          {allowRate !== null ? `${allowRate}%` : "—"}
        </strong>
        <span className="kpi-sub">{allowed} passed (200)</span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">POLICY DENIALS</span>
        <strong className="kpi-value mono tone-deny">{denied403}</strong>
        <span className="kpi-sub">RBAC / Scope (403)</span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">AUTH REJECTS</span>
        <strong className="kpi-value mono tone-warn">{auth401}</strong>
        <span className="kpi-sub">Zero-Trust (401)</span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">RATE LIMITS</span>
        <strong className="kpi-value mono tone-purple">{rate429}</strong>
        <span className="kpi-sub">Quota Guard (429)</span>
      </div>

      <div className="kpi-cell">
        <span className="kpi-label">AVG LATENCY</span>
        <strong className="kpi-value mono tone-cyan">
          {avgLatency !== null ? `${avgLatency} ms` : "—"}
        </strong>
        <span className="kpi-sub">Policy eval</span>
      </div>

      <div className="kpi-cell kpi-quota-cell">
        <div className="kpi-quota-head">
          <span className="kpi-label">SUBJECT QUOTA</span>
          <span className={`mono quota-readout tone-${quotaTone}`}>
            {remaining}/{limit}
          </span>
        </div>
        <div
          className="quota-track"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`quota-fill quota-${quotaTone}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="kpi-sub">
          {resetRemainingSec !== null && resetRemainingSec > 0
            ? remaining === 0
              ? `Throttled · resets in ${resetRemainingSec}s`
              : `Window resets in ${resetRemainingSec}s`
            : `${Math.round((health?.rateLimit.windowMs ?? 60_000) / 1000)}s sliding window`}
        </span>
      </div>
    </section>
  );
}
