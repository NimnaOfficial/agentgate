import crypto from "node:crypto";
import express, { type NextFunction, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { AuditStore } from "./audit.js";
import { createAuthMiddleware, gatewayLatencyMs, isOidcConfigured, type AuthedRequest } from "./auth.js";
import { loadConfig } from "./config.js";
import {
  KNOWN_SERVICES,
  VALID_TOOL_NAMES,
  evaluatePolicy,
  executeTool,
  getPolicyCatalog,
  isValidToolName,
  resolveServiceFromPrompt,
  resolveToolFromPrompt
} from "./policy.js";
import { SlidingWindowRateLimiter } from "./rateLimiter.js";
import type { AppConfig, AuditEvent, ToolName } from "./types.js";

const MAX_PROMPT_LENGTH = 1000;
const MAX_SERVICE_LENGTH = 64;
const SAFE_SERVICE_PATTERN = /^[a-zA-Z0-9._-]+$/;
const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{4,64}$/;

export interface AgentGateAppContext {
  app: express.Express;
  config: AppConfig;
  auditStore: AuditStore;
  rateLimiter: SlidingWindowRateLimiter;
}

export function createApp(overrides?: Partial<AppConfig>): AgentGateAppContext {
  const config: AppConfig = {
    ...loadConfig(),
    ...overrides
  };

  const auditStore = new AuditStore(config.auditBufferSize);
  const rateLimiter = new SlidingWindowRateLimiter(
    config.rateLimitMax,
    config.rateLimitWindowMs
  );
  const authenticate = createAuthMiddleware(config, auditStore);

  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy) {
    app.set("trust proxy", 1);
  }

  // Request tracing ID middleware
  app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
    const incoming = req.headers["x-request-id"];
    const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
    const requestId =
      typeof candidate === "string" && SAFE_REQUEST_ID_PATTERN.test(candidate.trim())
        ? candidate.trim()
        : crypto.randomUUID();
    req.requestId = requestId;
    req.startedAt = process.hrtime.bigint();
    res.setHeader("X-Request-Id", requestId);
    next();
  });

  app.use(helmet());
  app.use(
    cors({
      origin: config.allowedOrigins,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Demo-Role", "X-Request-Id"],
      exposedHeaders: [
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "Retry-After",
        "X-Request-Id"
      ]
    })
  );
  app.use(express.json({ limit: "64kb" }));

  // Catch malformed JSON payloads cleanly
  app.use((err: unknown, req: AuthedRequest, res: Response, next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      "status" in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({
        error: "INVALID_JSON",
        message: "Request body must be valid JSON.",
        requestId: req.requestId
      });
      return;
    }
    next(err);
  });

  app.get("/api/v1/health", (req: AuthedRequest, res: Response) => {
    res.json({
      service: "agentgate",
      version: config.serviceVersion,
      status: "ok",
      authMode: config.authMode,
      oidcConfigured: isOidcConfigured(config),
      rateLimit: {
        max: config.rateLimitMax,
        windowMs: config.rateLimitWindowMs
      },
      timestamp: new Date().toISOString(),
      requestId: req.requestId
    });
  });

  app.get("/api/v1/policies", (req: AuthedRequest, res: Response) => {
    res.json({
      version: config.serviceVersion,
      authMode: config.authMode,
      knownServices: [...KNOWN_SERVICES],
      policies: getPolicyCatalog(),
      requestId: req.requestId
    });
  });

  app.post("/api/v1/agent/execute", authenticate, (req: AuthedRequest, res: Response) => {
    const identity = req.identity!;
    const requestId = req.requestId ?? crypto.randomUUID();
    const body = req.body as Record<string, unknown> | null | undefined;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        error: "BAD_REQUEST",
        message: "Request body must be a JSON object.",
        requestId
      });
      return;
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      res.status(400).json({
        error: "BAD_REQUEST",
        message: "prompt is required and must be a non-empty string.",
        requestId
      });
      return;
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({
        error: "BAD_REQUEST",
        message: `prompt must not exceed ${MAX_PROMPT_LENGTH} characters.`,
        requestId
      });
      return;
    }

    let requestedTool: ToolName;
    if (body.requestedTool !== undefined && body.requestedTool !== null && body.requestedTool !== "") {
      if (typeof body.requestedTool !== "string" || !isValidToolName(body.requestedTool)) {
        res.status(400).json({
          error: "BAD_REQUEST",
          message: `Unknown requestedTool. Supported tools: ${VALID_TOOL_NAMES.join(", ")}.`,
          requestId
        });
        return;
      }
      requestedTool = body.requestedTool;
    } else {
      requestedTool = resolveToolFromPrompt(prompt);
    }

    let targetService: string;
    if (body.targetService !== undefined && body.targetService !== null && body.targetService !== "") {
      if (typeof body.targetService !== "string") {
        res.status(400).json({
          error: "BAD_REQUEST",
          message: "targetService must be a string.",
          requestId
        });
        return;
      }
      const trimmedService = body.targetService.trim();
      if (
        trimmedService.length > MAX_SERVICE_LENGTH ||
        !SAFE_SERVICE_PATTERN.test(trimmedService)
      ) {
        res.status(400).json({
          error: "BAD_REQUEST",
          message: "targetService contains invalid characters or exceeds 64 characters.",
          requestId
        });
        return;
      }
      targetService = trimmedService;
    } else {
      targetService = resolveServiceFromPrompt(prompt);
    }

    const rl = rateLimiter.check(identity.sub);
    res.setHeader("X-RateLimit-Limit", String(rl.limit));
    res.setHeader("X-RateLimit-Remaining", String(rl.remaining));
    res.setHeader("X-RateLimit-Reset", String(rl.resetEpochSec));

    if (!rl.allowed) {
      res.setHeader("Retry-After", String(rl.retryAfterSec));
      const latencyMs = gatewayLatencyMs(req);
      const event: AuditEvent = {
        id: crypto.randomUUID(),
        requestId,
        ts: new Date().toISOString(),
        sub: identity.sub,
        roles: identity.roles,
        authSource: identity.authSource,
        tool: requestedTool,
        targetService,
        statusCode: 429,
        decision: "RATE_LIMITED",
        reason: `Quota exceeded (${config.rateLimitMax} req / ${Math.round(config.rateLimitWindowMs / 1000)}s)`,
        latencyMs
      };
      auditStore.record(event);
      res.status(429).json({
        error: "RATE_LIMITED",
        message: event.reason,
        tool: requestedTool,
        targetService,
        retryAfterSec: rl.retryAfterSec,
        auditId: event.id,
        requestId,
        latencyMs
      });
      return;
    }

    const decision = evaluatePolicy(identity, requestedTool);

    if (!decision.allowed) {
      const latencyMs = gatewayLatencyMs(req);
      const event: AuditEvent = {
        id: crypto.randomUUID(),
        requestId,
        ts: new Date().toISOString(),
        sub: identity.sub,
        roles: identity.roles,
        authSource: identity.authSource,
        tool: requestedTool,
        targetService,
        statusCode: 403,
        decision: "DENIED",
        reason: decision.reason,
        latencyMs
      };
      auditStore.record(event);
      res.status(403).json({
        error: "POLICY_DENIED",
        tool: requestedTool,
        riskLevel: decision.policy.riskLevel,
        targetService,
        requiredScope: decision.policy.requiredScope,
        allowedRoles: decision.policy.allowedRoles,
        reason: decision.reason,
        ...(decision.hint ? { hint: decision.hint } : {}),
        actor: identity,
        auditId: event.id,
        requestId,
        latencyMs
      });
      return;
    }

    const result = executeTool(requestedTool, targetService, identity.sub);
    const latencyMs = gatewayLatencyMs(req);
    const event: AuditEvent = {
      id: crypto.randomUUID(),
      requestId,
      ts: new Date().toISOString(),
      sub: identity.sub,
      roles: identity.roles,
      authSource: identity.authSource,
      tool: requestedTool,
      targetService,
      statusCode: 200,
      decision: "ALLOWED",
      reason: decision.reason,
      latencyMs
    };
    auditStore.record(event);

    res.json({
      decision: "ALLOWED",
      tool: requestedTool,
      riskLevel: decision.policy.riskLevel,
      targetService,
      reason: decision.reason,
      actor: identity,
      result,
      auditId: event.id,
      requestId,
      latencyMs
    });
  });

  app.get("/api/v1/audit", authenticate, (req: AuthedRequest, res: Response) => {
    const identity = req.identity!;
    const requestId = req.requestId ?? crypto.randomUUID();

    let statusCode: number | undefined;
    if (typeof req.query.status === "string" && req.query.status.trim()) {
      const parsed = Number.parseInt(req.query.status, 10);
      if (!Number.isFinite(parsed) || parsed < 100 || parsed > 599) {
        res.status(400).json({
          error: "BAD_REQUEST",
          message: "Query parameter 'status' must be a valid HTTP status code.",
          requestId
        });
        return;
      }
      statusCode = parsed;
    }

    let limit: number | undefined;
    if (typeof req.query.limit === "string" && req.query.limit.trim()) {
      const parsed = Number.parseInt(req.query.limit, 10);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > config.auditBufferSize) {
        res.status(400).json({
          error: "BAD_REQUEST",
          message: `Query parameter 'limit' must be between 1 and ${config.auditBufferSize}.`,
          requestId
        });
        return;
      }
      limit = parsed;
    }

    const { scope, events } = auditStore.queryForIdentity(identity, { statusCode, limit });

    res.json({
      scope,
      subject: identity.sub,
      count: events.length,
      events,
      requestId
    });
  });

  // 404 JSON fallback
  app.use((req: AuthedRequest, res: Response) => {
    res.status(404).json({
      error: "NOT_FOUND",
      message: `Route ${req.method} ${req.path} does not exist.`,
      requestId: req.requestId
    });
  });

  // Global error handler (never leaks stack traces)
  app.use((err: unknown, req: AuthedRequest, res: Response, _next: NextFunction) => {
    void _next;
    console.error(`[AgentGate][${req.requestId ?? "unknown"}] Unhandled error:`, err);
    res.status(500).json({
      error: "INTERNAL_SERVER_ERROR",
      message: "An unexpected gateway error occurred.",
      requestId: req.requestId
    });
  });

  return { app, config, auditStore, rateLimiter };
}
