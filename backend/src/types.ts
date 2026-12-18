export type ToolName =
  | "get_service_health"
  | "query_incident_logs"
  | "revoke_api_key";

export type RiskLevel = "low" | "medium" | "high";

export type Role = "viewer" | "operator" | "admin";

export type AuthMode = "oidc" | "demo";

export type AuthSource = "oidc-jwt" | "demo-header";

export interface Identity {
  sub: string;
  email?: string;
  roles: Role[];
  scopes: string[];
  authSource: AuthSource;
}

export interface ToolPolicy {
  name: ToolName;
  displayName: string;
  description: string;
  riskLevel: RiskLevel;
  allowedRoles: Role[];
  requiredScope: string;
  samplePrompt: string;
}

export type AuditDecision = "ALLOWED" | "DENIED" | "RATE_LIMITED";

export interface AuditEvent {
  id: string;
  requestId: string;
  ts: string;
  sub: string;
  roles: Role[];
  authSource: AuthSource;
  tool: ToolName | "auth_gate";
  targetService: string;
  statusCode: number;
  decision: AuditDecision;
  reason: string;
  latencyMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetEpochSec: number;
  retryAfterSec: number;
}

export interface AppConfig {
  port: number;
  serviceVersion: string;
  authMode: AuthMode;
  oidcJwksUri: string;
  oidcIssuer?: string;
  oidcAudience?: string;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  auditBufferSize: number;
  allowedOrigins: string[];
  trustProxy: boolean;
}
