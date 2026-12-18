import { useCallback, useEffect, useState } from "react";
import { AuditConsole } from "./components/AuditConsole.tsx";
import { DemoScenarios } from "./components/DemoScenarios.tsx";
import { IdentityPanel } from "./components/IdentityPanel.tsx";
import { KpiBar } from "./components/KpiBar.tsx";
import { PayloadInspector } from "./components/PayloadInspector.tsx";
import { PipelineVisualizer } from "./components/PipelineVisualizer.tsx";
import { PolicyMatrix } from "./components/PolicyMatrix.tsx";
import { RequestWorkbench } from "./components/RequestWorkbench.tsx";
import { TopBar } from "./components/TopBar.tsx";
import type {
  AuditEvent,
  AuditResponse,
  DemoRole,
  ExecutionTrace,
  HealthResponse,
  PolicyCatalogResponse,
  RateLimitSnapshot,
  ToolPolicy,
  UiAuthMode
} from "./types.ts";
import { inspectJwt } from "./utils/jwt.ts";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");

const DEMO_SCOPES: Record<Exclude<DemoRole, "none">, string[]> = {
  viewer: ["agent:read"],
  operator: ["agent:read", "logs:read"],
  admin: ["agent:read", "logs:read", "admin:revoke"]
};

type ScenarioId = "zero-trust-401" | "privesc-403" | "authorized-200" | "quota-429";

interface CallerCredentials {
  mode: UiAuthMode;
  demoRole: DemoRole;
  bearerToken: string;
}

interface ExecutePayload {
  prompt: string;
  requestedTool?: string;
  targetService?: string;
}

function buildHeaders(creds: CallerCredentials, json = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers["Content-Type"] = "application/json";
  const token = creds.bearerToken.trim().replace(/^Bearer\s+/i, "");
  if (creds.mode === "oidc" && token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (creds.mode === "demo" && creds.demoRole !== "none") {
    headers["X-Demo-Role"] = creds.demoRole;
  }
  return headers;
}

function describeActor(creds: CallerCredentials): string {
  if (creds.mode === "demo") {
    return creds.demoRole === "none" ? "anonymous" : `demo-${creds.demoRole}`;
  }
  const info = inspectJwt(creds.bearerToken);
  if (!creds.bearerToken.trim()) return "anonymous";
  return info?.sub ?? "bearer-jwt";
}

function readRateLimit(res: Response): RateLimitSnapshot | null {
  const limit = res.headers.get("X-RateLimit-Limit");
  const remaining = res.headers.get("X-RateLimit-Remaining");
  if (limit === null || remaining === null) return null;
  const reset = res.headers.get("X-RateLimit-Reset");
  const retryAfter = res.headers.get("Retry-After");
  return {
    limit: Number(limit),
    remaining: Number(remaining),
    resetEpochSec: reset !== null ? Number(reset) : null,
    retryAfterSec: retryAfter !== null ? Number(retryAfter) : null
  };
}

function pickString(body: unknown, key: string): string | null {
  if (body && typeof body === "object" && key in body) {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  }
  return null;
}

function hasAuthHeaders(creds: CallerCredentials): boolean {
  const headers = buildHeaders(creds, false);
  return Boolean(headers.Authorization || headers["X-Demo-Role"]);
}

interface GatewayMetadata {
  health: HealthResponse;
  catalog: PolicyCatalogResponse | null;
}

interface AuditFetchResult {
  events: AuditEvent[];
  scope: "organization" | "self" | "unauthenticated" | null;
  notice: string | null;
}

const UNAUTH_AUDIT_NOTICE =
  "Audit trail is identity-scoped: select a caller role or provide a valid Bearer JWT to view events.";

const EMPTY_AUDIT: AuditFetchResult = { events: [], scope: null, notice: null };

async function fetchGatewayMetadata(): Promise<GatewayMetadata | null> {
  try {
    const [healthRes, policyRes] = await Promise.all([
      fetch(`${API_BASE}/api/v1/health`),
      fetch(`${API_BASE}/api/v1/policies`)
    ]);
    if (!healthRes.ok) return null;
    const health = (await healthRes.json()) as HealthResponse;
    const catalog = policyRes.ok ? ((await policyRes.json()) as PolicyCatalogResponse) : null;
    return { health, catalog };
  } catch {
    return null;
  }
}

async function fetchAudit(creds: CallerCredentials): Promise<AuditFetchResult> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/audit`, { headers: buildHeaders(creds, false) });
    if (res.ok) {
      const data = (await res.json()) as AuditResponse;
      return { events: data.events, scope: data.scope, notice: null };
    }
    if (res.status === 401) {
      return { events: [], scope: "unauthenticated", notice: UNAUTH_AUDIT_NOTICE };
    }
    const body: unknown = await res.json().catch(() => null);
    return {
      events: [],
      scope: null,
      notice: `Audit request failed (HTTP ${res.status}): ${pickString(body, "message") ?? "unknown error"}`
    };
  } catch {
    return { events: [], scope: null, notice: "Audit feed unavailable: gateway is unreachable." };
  }
}

export default function App() {
  const [uiAuthMode, setUiAuthMode] = useState<UiAuthMode>("demo");
  const [demoRole, setDemoRole] = useState<DemoRole>("viewer");
  const [bearerToken, setBearerToken] = useState("");

  const [prompt, setPrompt] = useState("Check edge-proxy service health");
  const [requestedTool, setRequestedTool] = useState("");
  const [targetService, setTargetService] = useState("");

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [policies, setPolicies] = useState<ToolPolicy[]>([]);
  const [knownServices, setKnownServices] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [trace, setTrace] = useState<ExecutionTrace | null>(null);
  const [history, setHistory] = useState<ExecutionTrace[]>([]);
  const [rateLimit, setRateLimit] = useState<RateLimitSnapshot | null>(null);

  const [auditResult, setAuditResult] = useState<AuditFetchResult>(EMPTY_AUDIT);

  const credentials: CallerCredentials = { mode: uiAuthMode, demoRole, bearerToken };
  const hasCredentials = hasAuthHeaders(credentials);

  // The audit feed is identity-scoped; without credentials, derive the locked view instead of
  // querying (which would only pollute the audit log with console-generated 401s).
  const auditView: AuditFetchResult = hasCredentials
    ? auditResult
    : { events: [], scope: "unauthenticated", notice: UNAUTH_AUDIT_NOTICE };

  const applyMetadata = useCallback((meta: GatewayMetadata | null) => {
    if (!meta) {
      setBackendOnline(false);
      return;
    }
    setHealth(meta.health);
    setBackendOnline(true);
    if (meta.catalog) {
      setPolicies(meta.catalog.policies);
      setKnownServices(meta.catalog.knownServices);
    }
  }, []);

  const reloadMetadata = useCallback(() => {
    void fetchGatewayMetadata().then(applyMetadata);
  }, [applyMetadata]);

  const refreshAudit = useCallback(async (creds: CallerCredentials) => {
    if (!hasAuthHeaders(creds)) return;
    const result = await fetchAudit(creds);
    setAuditResult(result);
  }, []);

  useEffect(() => {
    // Hydrate gateway posture + live policy registry, then run periodic liveness checks.
    let cancelled = false;
    const tick = () => {
      void fetchGatewayMetadata().then((meta) => {
        if (!cancelled) applyMetadata(meta);
      });
    };
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [applyMetadata]);

  useEffect(() => {
    const creds: CallerCredentials = { mode: uiAuthMode, demoRole, bearerToken };
    if (!hasAuthHeaders(creds)) return;
    let cancelled = false;
    void fetchAudit(creds).then((result) => {
      if (!cancelled) setAuditResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [uiAuthMode, demoRole, bearerToken]);

  async function sendExecute(
    creds: CallerCredentials,
    payload: ExecutePayload,
    scenarioLabel?: string
  ): Promise<ExecutionTrace> {
    const started = performance.now();
    const actorLabel = describeActor(creds);
    try {
      const res = await fetch(`${API_BASE}/api/v1/agent/execute`, {
        method: "POST",
        headers: buildHeaders(creds),
        body: JSON.stringify(payload)
      });
      const body: unknown = await res.json().catch(() => ({ error: "NON_JSON_RESPONSE" }));
      return {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        statusCode: res.status,
        latencyMs: Math.round(performance.now() - started),
        requestId: res.headers.get("X-Request-Id"),
        tool: pickString(body, "tool") ?? payload.requestedTool ?? null,
        targetService: pickString(body, "targetService") ?? payload.targetService ?? null,
        actorLabel,
        rateLimit: readRateLimit(res),
        body,
        scenarioLabel
      };
    } catch (err) {
      setBackendOnline(false);
      return {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        statusCode: 0,
        latencyMs: Math.round(performance.now() - started),
        requestId: null,
        tool: payload.requestedTool ?? null,
        targetService: payload.targetService ?? null,
        actorLabel,
        rateLimit: null,
        body: { error: "NETWORK_ERROR", message: String(err), target: API_BASE },
        scenarioLabel
      };
    }
  }

  function commitTraces(newTraces: ExecutionTrace[]) {
    const last = newTraces[newTraces.length - 1];
    if (!last) return;
    setTrace(last);
    setHistory((prev) => [...newTraces.slice().reverse(), ...prev].slice(0, 200));
    const lastWithRate = [...newTraces].reverse().find((t) => t.rateLimit !== null);
    if (lastWithRate?.rateLimit) setRateLimit(lastWithRate.rateLimit);
  }

  async function runExecute(
    creds: CallerCredentials,
    payload: ExecutePayload,
    scenarioLabel?: string
  ) {
    setLoading(true);
    try {
      const result = await sendExecute(creds, payload, scenarioLabel);
      commitTraces([result]);
      await refreshAudit(creds);
    } finally {
      setLoading(false);
    }
  }

  async function runBurst(creds: CallerCredentials, count: number, scenarioLabel: string) {
    setLoading(true);
    try {
      const results: ExecutionTrace[] = [];
      for (let i = 0; i < count; i++) {
        const result = await sendExecute(
          creds,
          { prompt: "Check edge-proxy service health", requestedTool: "get_service_health", targetService: "edge-proxy" },
          scenarioLabel
        );
        results.push(result);
        if (result.statusCode === 429 || result.statusCode === 0) break;
      }
      const last = results[results.length - 1];
      if (last) {
        const statuses = results.map((r) => r.statusCode);
        results[results.length - 1] = {
          ...last,
          body: {
            burst: {
              requestsSent: results.length,
              statuses,
              allowed: statuses.filter((s) => s === 200).length,
              throttled: statuses.filter((s) => s === 429).length
            },
            finalResponse: last.body
          }
        };
      }
      commitTraces(results);
      await refreshAudit(creds);
    } finally {
      setLoading(false);
    }
  }

  function currentPayload(): ExecutePayload {
    return {
      prompt,
      ...(requestedTool ? { requestedTool } : {}),
      ...(targetService ? { targetService } : {})
    };
  }

  function handleQuickTest(policy: ToolPolicy) {
    setPrompt(policy.samplePrompt);
    setRequestedTool(policy.name);
    setTargetService("");
    void runExecute(credentials, { prompt: policy.samplePrompt, requestedTool: policy.name }, `Test ${policy.name}`);
  }

  function handleScenario(id: ScenarioId) {
    const serverIsDemo = health?.authMode !== "oidc";
    const persona = (role: DemoRole): CallerCredentials =>
      serverIsDemo ? { mode: "demo", demoRole: role, bearerToken } : credentials;

    // Reflect the scenario persona in the identity panel so reviewers see who is calling.
    const applyPersona = (role: DemoRole) => {
      if (serverIsDemo) {
        setUiAuthMode("demo");
        setDemoRole(role);
      }
    };

    switch (id) {
      case "zero-trust-401": {
        const anon: CallerCredentials = { mode: "demo", demoRole: "none", bearerToken: "" };
        applyPersona("none");
        setPrompt("Revoke auth-gateway API key");
        setRequestedTool("revoke_api_key");
        void runExecute(anon, { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key" }, "Zero-Trust Gate");
        break;
      }
      case "privesc-403":
        applyPersona("viewer");
        setPrompt("Revoke auth-gateway API key");
        setRequestedTool("revoke_api_key");
        void runExecute(
          persona("viewer"),
          { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key", targetService: "auth-gateway" },
          "Privilege Escalation Block"
        );
        break;
      case "authorized-200":
        applyPersona("admin");
        setPrompt("Revoke auth-gateway API key");
        setRequestedTool("revoke_api_key");
        void runExecute(
          persona("admin"),
          { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key", targetService: "auth-gateway" },
          "Authorized Execution"
        );
        break;
      case "quota-429": {
        applyPersona("operator");
        setPrompt("Check edge-proxy service health");
        setRequestedTool("get_service_health");
        setTargetService("edge-proxy");
        const max = health?.rateLimit.max ?? 10;
        void runBurst(persona("operator"), max + 2, "Quota Protection Burst");
        break;
      }
    }
  }

  // Session-derived metrics (used when the audit feed is not visible for the current identity)
  const countStatus = (code: number) => history.filter((t) => t.statusCode === code).length;
  const localAvgLatencyMs =
    history.length > 0
      ? Math.round(history.reduce((sum, t) => sum + t.latencyMs, 0) / history.length)
      : null;

  const jwtInfo = uiAuthMode === "oidc" ? inspectJwt(bearerToken) : null;
  const activeRoles =
    uiAuthMode === "demo" ? (demoRole === "none" ? [] : [demoRole]) : (jwtInfo?.roles ?? []);
  const activeScopes =
    uiAuthMode === "demo" ? (demoRole === "none" ? [] : DEMO_SCOPES[demoRole]) : (jwtInfo?.scopes ?? []);
  const isAuthenticated =
    uiAuthMode === "demo" ? demoRole !== "none" : Boolean(jwtInfo?.validFormat);

  return (
    <div className="shell">
      <TopBar
        apiBase={API_BASE}
        health={health}
        backendOnline={backendOnline}
        uiAuthMode={uiAuthMode}
        onChangeAuthMode={setUiAuthMode}
        onRefreshHealth={reloadMetadata}
      />

      {health?.authMode === "demo" && (
        <div className="demo-ribbon" role="status">
          <span className="demo-ribbon-dot" />
          <strong>DEMO MODE ACTIVE</strong> — backend accepts the opt-in <code className="inline-code">X-Demo-Role</code> header for local testing only. Deploy with <code className="inline-code">AUTH_MODE=oidc</code> for zero-trust enforcement.
        </div>
      )}

      <KpiBar
        events={auditView.events}
        localHistoryCount={history.length}
        localAllowCount={countStatus(200)}
        localDenyCount={countStatus(403)}
        localAuthRejectCount={countStatus(401)}
        localRateLimitCount={countStatus(429)}
        localAvgLatencyMs={localAvgLatencyMs}
        rateLimit={rateLimit}
        health={health}
      />

      <PipelineVisualizer trace={trace} loading={loading} />

      <DemoScenarios loading={loading} onRunScenario={handleScenario} />

      <div className="two-col">
        <IdentityPanel
          uiAuthMode={uiAuthMode}
          demoRole={demoRole}
          bearerToken={bearerToken}
          health={health}
          backendOnline={backendOnline}
          onChangeDemoRole={setDemoRole}
          onChangeBearerToken={setBearerToken}
        />
        <RequestWorkbench
          prompt={prompt}
          requestedTool={requestedTool}
          targetService={targetService}
          policies={policies}
          knownServices={knownServices}
          loading={loading}
          rateLimitMax={health?.rateLimit.max ?? 10}
          onChangePrompt={setPrompt}
          onChangeRequestedTool={setRequestedTool}
          onChangeTargetService={setTargetService}
          onExecute={() => void runExecute(credentials, currentPayload())}
          onBurst={() =>
            void runBurst(credentials, Math.min(20, (health?.rateLimit.max ?? 10) + 2), "Manual Burst")
          }
        />
      </div>

      <PolicyMatrix
        policies={policies}
        activeRoles={activeRoles}
        activeScopes={activeScopes}
        isAuthenticated={isAuthenticated}
        loading={loading}
        onQuickTest={handleQuickTest}
      />

      <PayloadInspector trace={trace} />

      <AuditConsole
        events={auditView.events}
        auditScope={auditView.scope}
        auditNotice={auditView.notice}
        onRefresh={() => void refreshAudit(credentials)}
      />

      <footer className="footer">
        <span>
          AgentGate · Govern AI Agents · Govern APIs · Connect Systems · Secure Identities
        </span>
        <span className="mono">MIT © K. G. L. Sandanimne / NimnaOfficial</span>
      </footer>
    </div>
  );
}
