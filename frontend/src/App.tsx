import { useCallback, useEffect, useRef, useState } from "react";
import { AuditConsole } from "./components/AuditConsole.tsx";
import { DecisionMatrix } from "./components/DecisionMatrix.tsx";
import { DemoScenarios } from "./components/DemoScenarios.tsx";
import { IdentityPanel } from "./components/IdentityPanel.tsx";
import { KpiBar } from "./components/KpiBar.tsx";
import { LatencyWaveform } from "./components/LatencyWaveform.tsx";
import { PayloadInspector } from "./components/PayloadInspector.tsx";
import { PipelineVisualizer } from "./components/PipelineVisualizer.tsx";
import { PolicyMatrix } from "./components/PolicyMatrix.tsx";
import { RequestWorkbench } from "./components/RequestWorkbench.tsx";
import { TacticalGlobe } from "./components/TacticalGlobe.tsx";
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
import {
  completeChoreoCallbackOrRestore,
  getChoreoOidcConfig,
  signInWithChoreo,
  signOutFromChoreo
} from "./utils/choreoAuth.ts";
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

function hasAuthHeaders(creds: CallerCredentials): boolean {
  const headers = buildHeaders(creds, false);
  return Boolean(headers.Authorization || headers["X-Demo-Role"]);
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
  const [tourRunning, setTourRunning] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [choreoSignedIn, setChoreoSignedIn] = useState(false);
  const [choreoBusy, setChoreoBusy] = useState(false);
  const [choreoError, setChoreoError] = useState<string | null>(null);
  const tourCancelRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const initialModeAlignedRef = useRef(false);
  const choreoConfig = getChoreoOidcConfig();

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      tourCancelRef.current = true;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const credentials: CallerCredentials = { mode: uiAuthMode, demoRole, bearerToken };
  const hasCredentials = hasAuthHeaders(credentials);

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
    if (!initialModeAlignedRef.current) {
      initialModeAlignedRef.current = true;
      if (meta.health.authMode === "oidc") {
        setUiAuthMode("oidc");
      }
    }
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
    let cancelled = false;
    void completeChoreoCallbackOrRestore().then((result) => {
      if (cancelled) return;
      if (result.error) {
        setChoreoError(result.error);
        setUiAuthMode("oidc");
        notify(`Choreo IAM sign-in failed: ${result.error}`);
        return;
      }
      if (result.signedIn && result.accessToken) {
        setChoreoSignedIn(true);
        setChoreoError(null);
        setUiAuthMode("oidc");
        setBearerToken(result.accessToken);
        notify("Authenticated via Choreo IAM (OIDC PKCE)");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [notify]);

  async function handleChoreoSignIn() {
    setChoreoBusy(true);
    setChoreoError(null);
    try {
      await signInWithChoreo();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setChoreoError(msg);
      notify(`Choreo sign-in error: ${msg}`);
      setChoreoBusy(false);
    }
  }

  async function handleChoreoSignOut() {
    setChoreoBusy(true);
    setChoreoError(null);
    try {
      await signOutFromChoreo();
      setChoreoSignedIn(false);
      setBearerToken("");
      setAuditResult(EMPTY_AUDIT);
      notify("Signed out from Choreo IAM");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setChoreoError(msg);
      notify(`Sign-out notice: ${msg}`);
    } finally {
      setChoreoBusy(false);
    }
  }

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
        latencyMs: Math.round((performance.now() - started) * 100) / 100,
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
        latencyMs: Math.round((performance.now() - started) * 100) / 100,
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
          {
            prompt: "Check edge-proxy service health",
            requestedTool: "get_service_health",
            targetService: "edge-proxy"
          },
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
    void runExecute(
      credentials,
      { prompt: policy.samplePrompt, requestedTool: policy.name },
      `EXEC ${policy.name}`
    );
  }

  async function handleScenario(id: ScenarioId) {
    const serverIsDemo = health?.authMode !== "oidc";
    const persona = (role: DemoRole): CallerCredentials =>
      serverIsDemo ? { mode: "demo", demoRole: role, bearerToken } : credentials;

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
        setTargetService("auth-gateway");
        await runExecute(
          anon,
          { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key", targetService: "auth-gateway" },
          "ZERO-TRUST 401"
        );
        break;
      }
      case "privesc-403":
        applyPersona("viewer");
        setPrompt("Revoke auth-gateway API key");
        setRequestedTool("revoke_api_key");
        setTargetService("auth-gateway");
        await runExecute(
          persona("viewer"),
          { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key", targetService: "auth-gateway" },
          "PRIVESC BLOCK 403"
        );
        break;
      case "authorized-200":
        applyPersona("admin");
        setPrompt("Revoke auth-gateway API key");
        setRequestedTool("revoke_api_key");
        setTargetService("auth-gateway");
        await runExecute(
          persona("admin"),
          { prompt: "Revoke auth-gateway API key", requestedTool: "revoke_api_key", targetService: "auth-gateway" },
          "ADMIN EXEC 200"
        );
        break;
      case "quota-429": {
        applyPersona("operator");
        setPrompt("Check edge-proxy service health");
        setRequestedTool("get_service_health");
        setTargetService("edge-proxy");
        const max = health?.rateLimit.max ?? 10;
        await runBurst(persona("operator"), max + 2, "QUOTA BURST 429");
        break;
      }
    }
  }

  async function handleToggleTour() {
    if (tourRunning) {
      tourCancelRef.current = true;
      setTourRunning(false);
      setTourStep(null);
      notify("Auto-tour stopped");
      return;
    }

    const sequence: ScenarioId[] = [
      "zero-trust-401",
      "privesc-403",
      "authorized-200",
      "quota-429"
    ];
    tourCancelRef.current = false;
    setTourRunning(true);
    notify("Started 4-stage Zero-Trust lifecycle tour");

    try {
      for (let i = 0; i < sequence.length; i++) {
        if (tourCancelRef.current) break;
        setTourStep(i + 1);
        await handleScenario(sequence[i]);
        if (i < sequence.length - 1 && !tourCancelRef.current) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 1100));
        }
      }
      if (!tourCancelRef.current) {
        notify("Completed full 4-stage Zero-Trust lifecycle tour");
      }
    } finally {
      setTourRunning(false);
      setTourStep(null);
    }
  }

  const curlBody = JSON.stringify(currentPayload());
  const curlAuthLine =
    uiAuthMode === "oidc"
      ? `  -H "Authorization: Bearer ${bearerToken.trim() ? "<REDACTED_JWT>" : "$ACCESS_TOKEN"}" \\\n`
      : demoRole !== "none"
        ? `  -H "X-Demo-Role: ${demoRole}" \\\n`
        : "";
  const curlCommand = `curl -i -X POST "${API_BASE}/api/v1/agent/execute" \\\n  -H "Content-Type: application/json" \\\n${curlAuthLine}  -d '${curlBody}'`;

  const countStatus = (code: number) => history.filter((t) => t.statusCode === code).length;
  const localAvgLatencyMs =
    history.length > 0
      ? Math.round((history.reduce((sum, t) => sum + t.latencyMs, 0) / history.length) * 100) / 100
      : null;

  const useAuditCounts = auditView.events.length > 0;
  const totalAllow = useAuditCounts
    ? auditView.events.filter((e) => e.statusCode === 200).length
    : countStatus(200);
  const total401 = useAuditCounts
    ? auditView.events.filter((e) => e.statusCode === 401).length
    : countStatus(401);
  const total403 = useAuditCounts
    ? auditView.events.filter((e) => e.statusCode === 403).length
    : countStatus(403);
  const total429 = useAuditCounts
    ? auditView.events.filter((e) => e.statusCode === 429).length
    : countStatus(429);

  const jwtInfo = uiAuthMode === "oidc" ? inspectJwt(bearerToken) : null;
  const activeRoles =
    uiAuthMode === "demo" ? (demoRole === "none" ? [] : [demoRole]) : (jwtInfo?.roles ?? []);
  const activeScopes =
    uiAuthMode === "demo" ? (demoRole === "none" ? [] : DEMO_SCOPES[demoRole]) : (jwtInfo?.scopes ?? []);
  const isAuthenticated =
    uiAuthMode === "demo" ? demoRole !== "none" : Boolean(jwtInfo?.validFormat);

  return (
    <div className="hud-frame">
      {/* Side architectural calibration rulers (inspired by DataV perimeter HUD) */}
      <div className="hud-ruler hud-ruler-left" aria-hidden="true" />
      <div className="hud-ruler hud-ruler-right" aria-hidden="true" />

      <div className="shell">
        <TopBar
          apiBase={API_BASE}
          health={health}
          backendOnline={backendOnline}
          uiAuthMode={uiAuthMode}
          totalAllow={totalAllow}
          total401={total401}
          total403={total403}
          total429={total429}
          onChangeAuthMode={setUiAuthMode}
          onRefreshHealth={reloadMetadata}
        />

        {health?.authMode === "demo" && (
          <div className="demo-ribbon" role="status">
            <span className="demo-ribbon-dot" />
            <strong>DEMO MODE ACTIVE</strong> — Backend accepts opt-in{" "}
            <code className="inline-code">X-Demo-Role</code> for local evaluation only. Deploy with{" "}
            <code className="inline-code">AUTH_MODE=oidc</code> for zero-trust JWKS enforcement.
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

        {/* 3-Column Aerospace Tactical Command Grid */}
        <main className="command-grid">
          {/* LEFT RAIL: Live Policy Registry + Waveform + Decision Heatmap */}
          <div className="rail rail-left">
            <PolicyMatrix
              policies={policies}
              activeRoles={activeRoles}
              activeScopes={activeScopes}
              isAuthenticated={isAuthenticated}
              loading={loading}
              onQuickTest={handleQuickTest}
            />
            <LatencyWaveform events={auditView.events} history={history} />
            <DecisionMatrix events={auditView.events} history={history} />
          </div>

          {/* CENTER STAGE: Orbital 3D Zero-Trust Core + Pipeline + Scenarios + Command Deck */}
          <div className="rail rail-center">
            <TacticalGlobe
              trace={trace}
              events={auditView.events}
              loading={loading}
              authMode={health?.authMode ?? "demo"}
              backendOnline={backendOnline}
            />
            <PipelineVisualizer trace={trace} loading={loading} />
            <DemoScenarios
              loading={loading}
              tourRunning={tourRunning}
              tourStep={tourStep}
              onRunScenario={(id) => void handleScenario(id)}
              onToggleTour={() => void handleToggleTour()}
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
                void runBurst(
                  credentials,
                  Math.min(20, (health?.rateLimit.max ?? 10) + 2),
                  "MANUAL BURST 429"
                )
              }
            />
          </div>

          {/* RIGHT RAIL: Early-Warning Beacons + Caller Identity Dossier + Decision Telemetry */}
          <div className="rail rail-right">
            <IdentityPanel
              uiAuthMode={uiAuthMode}
              demoRole={demoRole}
              bearerToken={bearerToken}
              health={health}
              backendOnline={backendOnline}
              rateLimit={rateLimit}
              choreoConfig={choreoConfig}
              choreoSignedIn={choreoSignedIn}
              choreoBusy={choreoBusy}
              choreoError={choreoError}
              onChangeDemoRole={setDemoRole}
              onChangeBearerToken={(token) => {
                setBearerToken(token);
                if (!token.trim()) setChoreoSignedIn(false);
              }}
              onChoreoSignIn={() => void handleChoreoSignIn()}
              onChoreoSignOut={() => void handleChoreoSignOut()}
            />
            <PayloadInspector trace={trace} curlCommand={curlCommand} onNotify={notify} />
          </div>
        </main>

        {/* FULL-WIDTH BOTTOM DOCK: Identity-Scoped Forensic Audit Console */}
        <AuditConsole
          events={auditView.events}
          auditScope={auditView.scope}
          auditNotice={auditView.notice}
          onRefresh={() => void refreshAudit(credentials)}
          onNotify={notify}
        />

        {toast && (
          <div className="hud-toast mono" role="status" aria-live="polite">
            <span className="sq sq-cyan" />
            <span>{toast}</span>
          </div>
        )}

        {/* Bottom Global HUD Telemetry Strip */}
        <footer className="hud-footer mono">
          <div className="footer-pills">
            <span><i className="sq sq-cyan" />GOVERN AI AGENTS</span>
            <span><i className="sq sq-ok" />GOVERN APIS</span>
            <span><i className="sq sq-warn" />CONNECT SYSTEMS</span>
            <span><i className="sq sq-deny" />SECURE IDENTITIES</span>
          </div>
          <span className="footer-copy">
            AGENTGATE // OPENAPI 3.0.3 · OIDC JWKS · MIT © NIMNAOFFICIAL
          </span>
        </footer>
      </div>
    </div>
  );
}
