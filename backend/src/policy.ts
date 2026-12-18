import type { Identity, ToolName, ToolPolicy } from "./types.js";

export const KNOWN_SERVICES = ["edge-proxy", "billing-api", "auth-gateway"] as const;

export const TOOL_POLICIES: Record<ToolName, ToolPolicy> = {
  get_service_health: {
    name: "get_service_health",
    displayName: "Get Service Health",
    description: "Read uptime, error rate, and p95 latency telemetry for a registered service.",
    riskLevel: "low",
    allowedRoles: ["viewer", "operator", "admin"],
    requiredScope: "agent:read",
    samplePrompt: "Check edge-proxy service health"
  },
  query_incident_logs: {
    name: "query_incident_logs",
    displayName: "Query Incident Logs",
    description: "Inspect recent warning, error, and gateway security logs for a target service.",
    riskLevel: "medium",
    allowedRoles: ["operator", "admin"],
    requiredScope: "logs:read",
    samplePrompt: "Fetch billing-api incident logs"
  },
  revoke_api_key: {
    name: "revoke_api_key",
    displayName: "Revoke API Key",
    description: "Immediately revoke and quarantine an active production service API credential.",
    riskLevel: "high",
    allowedRoles: ["admin"],
    requiredScope: "admin:revoke",
    samplePrompt: "Revoke auth-gateway API key"
  }
};

export const VALID_TOOL_NAMES = Object.keys(TOOL_POLICIES) as ToolName[];

export function isValidToolName(value: string): value is ToolName {
  return Object.prototype.hasOwnProperty.call(TOOL_POLICIES, value);
}

export function getPolicyCatalog(): ToolPolicy[] {
  return VALID_TOOL_NAMES.map((name) => TOOL_POLICIES[name]);
}

export function resolveToolFromPrompt(prompt: string): ToolName {
  const text = prompt.toLowerCase();
  if (/(revoke|rotate|disable|delete|kill).*(key|token|credential|secret)|revoke api key/.test(text)) {
    return "revoke_api_key";
  }
  if (/(log|logs|error|incident|trace|500|timeout|audit|stack)/.test(text)) {
    return "query_incident_logs";
  }
  return "get_service_health";
}

export function resolveServiceFromPrompt(prompt: string): string {
  const text = prompt.toLowerCase();
  return KNOWN_SERVICES.find((svc) => text.includes(svc)) ?? "edge-proxy";
}

export function evaluatePolicy(
  identity: Identity,
  tool: ToolName
): { allowed: boolean; reason: string; hint?: string; policy: ToolPolicy } {
  const policy = TOOL_POLICIES[tool];
  const hasScope = identity.scopes.includes(policy.requiredScope);
  const hasRole = identity.roles.some((r) => policy.allowedRoles.includes(r));

  if (hasScope || hasRole) {
    const matchedBases: string[] = [];
    if (hasScope) matchedBases.push(`scope '${policy.requiredScope}'`);
    if (hasRole) {
      const matchedRoles = identity.roles.filter((r) => policy.allowedRoles.includes(r));
      matchedBases.push(`role [${matchedRoles.join(", ")}]`);
    }
    return {
      allowed: true,
      reason: `Allowed via ${matchedBases.join(" and ")}`,
      policy
    };
  }

  const hasAnyToolScope = identity.scopes.some((s) =>
    s === "agent:read" || s === "logs:read" || s === "admin:revoke"
  );
  const hint =
    identity.authSource === "oidc-jwt" && identity.roles.length === 0 && !hasAnyToolScope
      ? "Verified OIDC token has no recognized AgentGate roles or tool scopes. Expose 'roles' in Choreo IAM Access Token attributes and assign viewer, operator, or admin."
      : undefined;

  return {
    allowed: false,
    reason: `Denied: requires scope '${policy.requiredScope}' or role [${policy.allowedRoles.join(", ")}]`,
    ...(hint ? { hint } : {}),
    policy
  };
}

export function executeTool(tool: ToolName, service: string, actorSub: string) {
  const now = new Date().toISOString();

  switch (tool) {
    case "get_service_health":
      return {
        service,
        status: "healthy",
        uptimePercent: service === "billing-api" ? 99.81 : service === "auth-gateway" ? 99.99 : 99.97,
        p95LatencyMs: service === "auth-gateway" ? 28 : service === "billing-api" ? 54 : 42,
        activeInstances: service === "edge-proxy" ? 6 : 3,
        checkedAt: now
      };
    case "query_incident_logs":
      return {
        service,
        window: "last_15m",
        entries: [
          {
            ts: now,
            level: "WARN",
            code: "UPSTREAM_RETRY",
            detail: `Retried upstream call to ${service} once (140ms)`
          },
          {
            ts: now,
            level: "INFO",
            code: "JWKS_CACHE_HIT",
            detail: "Validated bearer signature from cached OIDC JWKS keyset"
          }
        ]
      };
    case "revoke_api_key": {
      const cleanSlug = service.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "svc";
      return {
        service,
        action: "api_key_revoked",
        revokedKeyId: `ag_${cleanSlug}_prod_01`,
        approvedBy: actorSub,
        propagationTarget: "choreo-api-gateway-edge",
        executedAt: now
      };
    }
  }
}
