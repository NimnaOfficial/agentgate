import { Fragment, useState } from "react";
import type { AuditEvent } from "../types.ts";
import { statusBadgeClass } from "../utils/status.ts";

interface AuditConsoleProps {
  events: AuditEvent[];
  auditScope: "organization" | "self" | "unauthenticated" | null;
  auditNotice: string | null;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

type StatusFilter = "ALL" | "200" | "401" | "403" | "429";

export function AuditConsole({
  events,
  auditScope,
  auditNotice,
  onRefresh,
  onNotify
}: AuditConsoleProps) {
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const query = search.trim().toLowerCase();
  const filtered = events.filter((ev) => {
    if (filter !== "ALL" && String(ev.statusCode) !== filter) return false;
    if (!query) return true;
    return (
      ev.tool.toLowerCase().includes(query) ||
      ev.sub.toLowerCase().includes(query) ||
      ev.targetService.toLowerCase().includes(query) ||
      ev.reason.toLowerCase().includes(query) ||
      ev.id.toLowerCase().includes(query) ||
      (ev.requestId ?? "").toLowerCase().includes(query)
    );
  });

  const countBy = (code: StatusFilter) =>
    code === "ALL"
      ? events.length
      : events.filter((e) => String(e.statusCode) === code).length;

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(filtered, null, 2));
      setCopied(true);
      onNotify(`Copied ${filtered.length} audit event${filtered.length === 1 ? "" : "s"} as JSON`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agentgate-audit-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filtered.length} audit event${filtered.length === 1 ? "" : "s"}`);
  }

  return (
    <section className="hud-panel hud-corners audit-card" aria-label="Identity-Scoped Audit Console">
      <div className="panel-head">
        <div className="panel-title-group">
          <span className="sec-index">F</span>
          <div>
            <h2>IDENTITY-SCOPED AUDIT LOG</h2>
            <span className="panel-sub">
              ADMIN = ORG-WIDE VISIBILITY · NON-ADMIN = SELF-SCOPED BY VERIFIED SUB
            </span>
          </div>
        </div>

        <div className="audit-head-actions">
          {auditScope && (
            <span
              className={`mono metric-tag ${
                auditScope === "organization"
                  ? "tag-cyan"
                  : auditScope === "self"
                    ? "tag-ok"
                    : "tag-warn"
              }`}
            >
              SCOPE: {auditScope.toUpperCase()}
            </span>
          )}
          <button type="button" className="btn-compact mono" onClick={onRefresh}>
            REFRESH
          </button>
          <button
            type="button"
            className="btn-compact mono"
            disabled={filtered.length === 0}
            onClick={handleCopyJson}
          >
            {copied ? "COPIED" : "COPY JSON"}
          </button>
          <button
            type="button"
            className="btn-compact mono"
            disabled={filtered.length === 0}
            onClick={handleExportJson}
          >
            EXPORT JSON
          </button>
        </div>
      </div>

      {auditNotice && (
        <div className="alert-banner alert-warn" style={{ marginBottom: 10 }}>
          {auditNotice}
        </div>
      )}

      <div className="audit-toolbar">
        <div className="filter-pills" role="group" aria-label="Filter by HTTP status">
          {(["ALL", "200", "401", "403", "429"] as StatusFilter[]).map((code) => (
            <button
              key={code}
              type="button"
              className={`filter-pill mono ${filter === code ? "active" : ""}`}
              onClick={() => setFilter(code)}
            >
              <span>{code}</span>
              <span className="pill-count">{countBy(code)}</span>
            </button>
          ))}
        </div>

        <div className="audit-search-wrap">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by tool, subject, service, reason, or requestId..."
            aria-label="Search audit log"
          />
        </div>
      </div>

      <div className="table-scroll">
        <table className="audit-table">
          <thead>
            <tr>
              <th>STATUS</th>
              <th>TIME</th>
              <th>SUBJECT</th>
              <th>TOOL</th>
              <th>SERVICE</th>
              <th>DECISION REASON</th>
              <th className="num-col">LATENCY</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-cell mono">
                  {events.length === 0
                    ? "NO AUDIT EVENTS VISIBLE FOR ACTIVE CALLER IDENTITY."
                    : "NO EVENTS MATCH ACTIVE FILTER OR SEARCH QUERY."}
                </td>
              </tr>
            ) : (
              filtered.map((ev) => {
                const isExpanded = expandedId === ev.id;
                const timeLabel = new Date(ev.ts).toLocaleTimeString([], {
                  hour12: false,
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit"
                });
                return (
                  <Fragment key={ev.id}>
                    <tr
                      className={`audit-row ${isExpanded ? "expanded" : ""}`}
                      onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                      title="Click to inspect full forensic audit record"
                    >
                      <td>
                        <span className={`badge ${statusBadgeClass(ev.statusCode)}`}>
                          {ev.statusCode}
                        </span>
                      </td>
                      <td className="mono muted-cell">{timeLabel}</td>
                      <td className="mono">{ev.sub}</td>
                      <td className="mono tool-cell">{ev.tool}</td>
                      <td className="mono">{ev.targetService}</td>
                      <td className="reason-cell">{ev.reason}</td>
                      <td className="mono num-col">{ev.latencyMs} ms</td>
                    </tr>
                    {isExpanded && (
                      <tr className="audit-detail-row">
                        <td colSpan={7}>
                          <div className="audit-detail-grid">
                            <div>
                              <span className="claims-key">AUDIT ID</span>
                              <div className="mono">{ev.id}</div>
                            </div>
                            <div>
                              <span className="claims-key">REQUEST ID</span>
                              <div className="mono">{ev.requestId ?? "—"}</div>
                            </div>
                            <div>
                              <span className="claims-key">AUTH SOURCE</span>
                              <div className="mono">{ev.authSource}</div>
                            </div>
                            <div>
                              <span className="claims-key">ROLES</span>
                              <div className="mono">
                                {ev.roles.length > 0 ? ev.roles.join(", ") : "none"}
                              </div>
                            </div>
                            <div>
                              <span className="claims-key">DECISION</span>
                              <div className="mono">{ev.decision}</div>
                            </div>
                            <div>
                              <span className="claims-key">TIMESTAMP (ISO)</span>
                              <div className="mono">{ev.ts}</div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
