export type DemoRole = "none" | "viewer" | "operator" | "admin";
export type UiAuthMode = "demo" | "oidc";
export type RiskLevel = "low" | "medium" | "high";

export interface HealthResponse {
  service: string;
  version: string;
  status: string;
  authMode: "oidc" | "demo";
  oidcConfigured: boolean;
  rateLimit: {
    max: number;
    windowMs: number;
  };
  timestamp: string;
  requestId?: string;
}

export interface ToolPolicy {
  name: string;
  displayName: string;
  description: string;
  riskLevel: RiskLevel;
  allowedRoles: string[];
  requiredScope: string;
  samplePrompt: string;
}

export interface PolicyCatalogResponse {
  version: string;
  authMode: "oidc" | "demo";
  knownServices: string[];
  policies: ToolPolicy[];
  requestId?: string;
}

export interface AuditEvent {
  id: string;
  requestId?: string;
  ts: string;
  sub: string;
  roles: string[];
  authSource: "oidc-jwt" | "demo-header";
  tool: string;
  targetService: string;
  statusCode: number;
  decision: "ALLOWED" | "DENIED" | "RATE_LIMITED";
  reason: string;
  latencyMs: number;
}

export interface AuditResponse {
  scope: "organization" | "self";
  subject: string;
  count: number;
  events: AuditEvent[];
  requestId?: string;
}

export interface RateLimitSnapshot {
  limit: number;
  remaining: number;
  resetEpochSec: number | null;
  retryAfterSec: number | null;
}

export interface ExecutionTrace {
  id: string;
  timestamp: string;
  statusCode: number;
  latencyMs: number;
  requestId: string | null;
  tool: string | null;
  targetService: string | null;
  actorLabel: string;
  rateLimit: RateLimitSnapshot | null;
  body: unknown;
  scenarioLabel?: string;
}

export interface DecodedJwtInfo {
  validFormat: boolean;
  header: Record<string, unknown> | null;
  payload: Record<string, unknown> | null;
  sub: string | null;
  iss: string | null;
  aud: string | null;
  email: string | null;
  exp: number | null;
  iat: number | null;
  scopes: string[];
  roles: string[];
}
