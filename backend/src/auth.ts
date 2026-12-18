import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AuditStore } from "./audit.js";
import type { AppConfig, Identity, Role } from "./types.js";

export interface AuthedRequest extends Request {
  requestId?: string;
  startedAt?: bigint;
  identity?: Identity;
}

/** End-to-end gateway latency (request arrival → decision) in ms, 2-decimal precision. */
export function gatewayLatencyMs(req: AuthedRequest): number {
  if (req.startedAt === undefined) return 0;
  const elapsedNs = Number(process.hrtime.bigint() - req.startedAt);
  return Math.round(elapsedNs / 10_000) / 100;
}

const VALID_ROLES = new Set<Role>(["viewer", "operator", "admin"]);

const ALLOWED_JWT_ALGORITHMS = [
  "RS256",
  "RS384",
  "RS512",
  "ES256",
  "ES384",
  "ES512",
  "PS256"
];

const JWT_CLOCK_TOLERANCE_SEC = 5;

function normalizeRoleCandidate(raw: string): Role | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  // Support WSO2 Asgardeo / Choreo IAM group prefixes such as "Application/admin" or "Internal/operator"
  const leaf = cleaned.includes("/") ? cleaned.slice(cleaned.lastIndexOf("/") + 1) : cleaned;
  return VALID_ROLES.has(leaf as Role) ? (leaf as Role) : null;
}

export function parseRoles(payload: JWTPayload): Role[] {
  const realmRoles =
    typeof payload.realm_access === "object" &&
    payload.realm_access !== null &&
    Array.isArray((payload.realm_access as { roles?: unknown }).roles)
      ? (payload.realm_access as { roles: unknown[] }).roles
      : [];

  const rawSources: unknown[] = [
    payload.roles,
    payload.groups,
    payload.role,
    realmRoles
  ];

  const candidates: string[] = [];
  for (const src of rawSources) {
    if (Array.isArray(src)) {
      for (const item of src) {
        if (typeof item === "string") {
          candidates.push(...item.split(/[\s,]+/));
        }
      }
    } else if (typeof src === "string") {
      candidates.push(...src.split(/[\s,]+/));
    }
  }

  const mapped = candidates
    .map(normalizeRoleCandidate)
    .filter((role): role is Role => role !== null);

  return Array.from(new Set(mapped));
}

export function parseScopes(payload: JWTPayload): string[] {
  const scopes = new Set<string>();
  if (typeof payload.scope === "string") {
    for (const token of payload.scope.split(/\s+/)) {
      if (token) scopes.add(token);
    }
  }
  if (Array.isArray(payload.scp)) {
    for (const item of payload.scp) {
      if (typeof item === "string" && item.trim()) {
        scopes.add(item.trim());
      }
    }
  } else if (typeof payload.scp === "string") {
    for (const token of payload.scp.split(/\s+/)) {
      if (token) scopes.add(token);
    }
  }
  return Array.from(scopes);
}

function createJwksSafe(jwksUri: string): ReturnType<typeof createRemoteJWKSet> | null {
  if (!jwksUri) return null;
  try {
    const parsed = new URL(jwksUri);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return createRemoteJWKSet(parsed);
  } catch {
    return null;
  }
}

export function isOidcConfigured(config: AppConfig): boolean {
  return createJwksSafe(config.oidcJwksUri) !== null;
}

export function createAuthMiddleware(config: AppConfig, auditStore: AuditStore) {
  const jwks = createJwksSafe(config.oidcJwksUri);

  return async function authenticate(
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const requestId = req.requestId ?? crypto.randomUUID();
    const authHeader = req.headers.authorization;

    if (config.authMode === "demo" && !authHeader) {
      const rawHeader = req.headers["x-demo-role"];
      const demoRole = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim().toLowerCase();

      if (demoRole === "viewer" || demoRole === "operator" || demoRole === "admin") {
        req.identity = {
          sub: `demo-${demoRole}`,
          email: `${demoRole}@hyperii.local`,
          roles: [demoRole],
          scopes:
            demoRole === "admin"
              ? ["agent:read", "logs:read", "admin:revoke"]
              : demoRole === "operator"
                ? ["agent:read", "logs:read"]
                : ["agent:read"],
          authSource: "demo-header"
        };
        next();
        return;
      }

      const auditId = crypto.randomUUID();
      auditStore.record({
        id: auditId,
        requestId,
        ts: new Date().toISOString(),
        sub: "anonymous",
        roles: [],
        authSource: "demo-header",
        tool: "auth_gate",
        targetService: "-",
        statusCode: 401,
        decision: "DENIED",
        reason: "Missing Authorization Bearer token or valid X-Demo-Role header",
        latencyMs: gatewayLatencyMs(req)
      });
      res.status(401).json({
        error: "UNAUTHENTICATED",
        message: "Provide a Bearer JWT or select a valid demo role (viewer, operator, admin).",
        auditId,
        requestId
      });
      return;
    }

    if (!authHeader?.startsWith("Bearer ")) {
      const auditId = crypto.randomUUID();
      auditStore.record({
        id: auditId,
        requestId,
        ts: new Date().toISOString(),
        sub: "anonymous",
        roles: [],
        authSource: "oidc-jwt",
        tool: "auth_gate",
        targetService: "-",
        statusCode: 401,
        decision: "DENIED",
        reason: "Missing Bearer token in Authorization header",
        latencyMs: gatewayLatencyMs(req)
      });
      res.status(401).json({
        error: "UNAUTHENTICATED",
        message: "Missing Authorization: Bearer <token> header.",
        auditId,
        requestId
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      const auditId = crypto.randomUUID();
      auditStore.record({
        id: auditId,
        requestId,
        ts: new Date().toISOString(),
        sub: "anonymous",
        roles: [],
        authSource: "oidc-jwt",
        tool: "auth_gate",
        targetService: "-",
        statusCode: 401,
        decision: "DENIED",
        reason: "Empty Bearer token in Authorization header",
        latencyMs: gatewayLatencyMs(req)
      });
      res.status(401).json({
        error: "UNAUTHENTICATED",
        message: "Authorization Bearer token must not be empty.",
        auditId,
        requestId
      });
      return;
    }

    if (!jwks) {
      const auditId = crypto.randomUUID();
      auditStore.record({
        id: auditId,
        requestId,
        ts: new Date().toISOString(),
        sub: "unverified",
        roles: [],
        authSource: "oidc-jwt",
        tool: "auth_gate",
        targetService: "-",
        statusCode: 500,
        decision: "DENIED",
        reason: "OIDC_JWKS_URI is not configured or invalid; gateway failed closed",
        latencyMs: gatewayLatencyMs(req)
      });
      res.status(500).json({
        error: "OIDC_NOT_CONFIGURED",
        message: "Server is running in AUTH_MODE=oidc without a valid OIDC_JWKS_URI configured.",
        auditId,
        requestId
      });
      return;
    }

    try {
      // 6-point OIDC JWT verification:
      // 1) Remote JWKS signature, 2) explicit asymmetric algorithms only (blocks alg=none/HS*),
      // 3) structural validity & non-empty sub, 4) exp/nbf with tight clock tolerance,
      // 5) issuer (iss), 6) audience (aud = Choreo Client ID to prevent cross-app token reuse).
      const { payload } = await jwtVerify(token, jwks, {
        algorithms: ALLOWED_JWT_ALGORITHMS,
        clockTolerance: JWT_CLOCK_TOLERANCE_SEC,
        ...(config.oidcIssuer ? { issuer: config.oidcIssuer } : {}),
        ...(config.oidcAudience ? { audience: config.oidcAudience } : {})
      });

      const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
      if (!sub) {
        throw new Error("JWT is missing a non-empty 'sub' claim");
      }

      req.identity = {
        sub,
        email: typeof payload.email === "string" ? payload.email : undefined,
        roles: parseRoles(payload),
        scopes: parseScopes(payload),
        authSource: "oidc-jwt"
      };
      next();
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Invalid JWT";
      const auditId = crypto.randomUUID();
      auditStore.record({
        id: auditId,
        requestId,
        ts: new Date().toISOString(),
        sub: "unverified",
        roles: [],
        authSource: "oidc-jwt",
        tool: "auth_gate",
        targetService: "-",
        statusCode: 401,
        decision: "DENIED",
        reason: `JWT verification failed: ${reason}`,
        latencyMs: gatewayLatencyMs(req)
      });
      res.status(401).json({
        error: "INVALID_TOKEN",
        message: reason,
        auditId,
        requestId
      });
    }
  };
}
