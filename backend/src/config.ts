import type { AppConfig, AuthMode } from "./types.js";

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseAuthMode(raw: string | undefined): AuthMode {
  const normalized = (raw ?? "oidc").trim().toLowerCase();
  if (normalized === "demo") {
    return "demo";
  }
  if (normalized !== "oidc") {
    console.warn(
      `[AgentGate] Unrecognized AUTH_MODE="${raw}". Failing closed to AUTH_MODE=oidc.`
    );
  }
  return "oidc";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const allowedOrigins = (env.ALLOWED_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: parsePositiveInt(env.PORT, 8080),
    serviceVersion: env.npm_package_version ?? "1.0.0",
    authMode: parseAuthMode(env.AUTH_MODE),
    oidcJwksUri: (env.OIDC_JWKS_URI ?? "").trim(),
    oidcIssuer: env.OIDC_ISSUER?.trim() || undefined,
    oidcAudience: env.OIDC_AUDIENCE?.trim() || undefined,
    rateLimitMax: parsePositiveInt(env.RATE_LIMIT_MAX, 10),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60_000),
    auditBufferSize: parsePositiveInt(env.AUDIT_BUFFER_SIZE, 200),
    allowedOrigins,
    trustProxy: (env.TRUST_PROXY ?? "false").toLowerCase() === "true"
  };
}
