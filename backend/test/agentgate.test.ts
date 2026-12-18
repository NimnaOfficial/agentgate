import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createApp } from "../src/app.js";
import type { AppConfig } from "../src/types.js";

async function startServer(overrides?: Partial<AppConfig>) {
  const ctx = createApp(overrides);
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind ephemeral port");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    ...ctx,
    server,
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      )
  };
}

describe("AgentGate Gateway — Demo Mode & Policy Engine", () => {
  let gateway: Awaited<ReturnType<typeof startServer>>;

  before(async () => {
    gateway = await startServer({
      authMode: "demo",
      rateLimitMax: 5,
      rateLimitWindowMs: 60_000,
      allowedOrigins: ["http://localhost:5173"]
    });
  });

  after(async () => {
    await gateway.close();
  });

  it("GET /api/v1/health returns 200 with metadata and X-Request-Id", async () => {
    const res = await fetch(`${gateway.baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("x-request-id"));

    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.service, "agentgate");
    assert.equal(body.status, "ok");
    assert.equal(body.authMode, "demo");
    assert.deepEqual(body.rateLimit, { max: 5, windowMs: 60_000 });
  });

  it("GET /api/v1/policies returns live tool registry and known services", async () => {
    const res = await fetch(`${gateway.baseUrl}/api/v1/policies`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      policies: Array<{ name: string; riskLevel: string; requiredScope: string }>;
      knownServices: string[];
    };
    assert.equal(body.policies.length, 3);
    assert.deepEqual(
      body.policies.map((p) => p.name),
      ["get_service_health", "query_incident_logs", "revoke_api_key"]
    );
    assert.ok(body.knownServices.includes("edge-proxy"));
  });

  it("Unauthenticated POST /api/v1/agent/execute returns 401 and records audit event", async () => {
    gateway.auditStore.clear();
    const res = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Check edge-proxy service health" })
    });
    assert.equal(res.status, 401);
    const body = (await res.json()) as { error: string; auditId: string };
    assert.equal(body.error, "UNAUTHENTICATED");
    assert.ok(body.auditId);

    const events = gateway.auditStore.getAll();
    assert.equal(events.length, 1);
    assert.equal(events[0].statusCode, 401);
    assert.equal(events[0].tool, "auth_gate");
  });

  it("viewer succeeds on low-risk get_service_health (200) and is blocked on medium/high risk (403)", async () => {
    gateway.rateLimiter.reset();

    const okRes = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
      body: JSON.stringify({ prompt: "Check edge-proxy service health" })
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("x-ratelimit-limit"), "5");
    assert.equal(okRes.headers.get("x-ratelimit-remaining"), "4");
    const okBody = (await okRes.json()) as { decision: string; tool: string; riskLevel: string };
    assert.equal(okBody.decision, "ALLOWED");
    assert.equal(okBody.tool, "get_service_health");
    assert.equal(okBody.riskLevel, "low");

    const medRes = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
      body: JSON.stringify({ prompt: "Fetch billing-api incident logs" })
    });
    assert.equal(medRes.status, 403);
    const medBody = (await medRes.json()) as { error: string; reason: string; tool: string };
    assert.equal(medBody.error, "POLICY_DENIED");
    assert.equal(medBody.tool, "query_incident_logs");
    assert.match(medBody.reason, /logs:read/);

    const highRes = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
      body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
    });
    assert.equal(highRes.status, 403);
    const highBody = (await highRes.json()) as { error: string; reason: string; tool: string };
    assert.equal(highBody.error, "POLICY_DENIED");
    assert.equal(highBody.tool, "revoke_api_key");
    assert.match(highBody.reason, /admin:revoke/);
  });

  it("operator passes medium-risk query_incident_logs (200) but is blocked on high-risk revoke_api_key (403)", async () => {
    gateway.rateLimiter.reset();

    const medRes = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "operator" },
      body: JSON.stringify({ prompt: "Fetch billing-api incident logs" })
    });
    assert.equal(medRes.status, 200);
    const medBody = (await medRes.json()) as { decision: string; tool: string };
    assert.equal(medBody.decision, "ALLOWED");
    assert.equal(medBody.tool, "query_incident_logs");

    const highRes = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "operator" },
      body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
    });
    assert.equal(highRes.status, 403);
  });

  it("admin passes high-risk revoke_api_key (200)", async () => {
    gateway.rateLimiter.reset();

    const res = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      decision: string;
      tool: string;
      result: { action: string; approvedBy: string };
    };
    assert.equal(body.decision, "ALLOWED");
    assert.equal(body.tool, "revoke_api_key");
    assert.equal(body.result.action, "api_key_revoked");
    assert.equal(body.result.approvedBy, "demo-admin");
  });

  it("Bursting beyond RATE_LIMIT_MAX returns 429 with Retry-After and X-RateLimit-Remaining: 0", async () => {
    gateway.rateLimiter.reset();

    for (let i = 0; i < 5; i++) {
      const r = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
        body: JSON.stringify({ prompt: "Check edge-proxy service health" })
      });
      assert.equal(r.status, 200);
    }

    const throttled = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
      body: JSON.stringify({ prompt: "Check edge-proxy service health" })
    });
    assert.equal(throttled.status, 429);
    assert.equal(throttled.headers.get("x-ratelimit-remaining"), "0");
    assert.ok(Number(throttled.headers.get("retry-after")) >= 1);
    assert.ok(Number(throttled.headers.get("x-ratelimit-reset")) > 0);

    const body = (await throttled.json()) as { error: string; retryAfterSec: number };
    assert.equal(body.error, "RATE_LIMITED");
    assert.ok(body.retryAfterSec >= 1);
  });

  it("GET /api/v1/audit enforces strict identity isolation (self vs organization)", async () => {
    gateway.auditStore.clear();
    gateway.rateLimiter.reset();

    await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "viewer" },
      body: JSON.stringify({ prompt: "Check edge-proxy service health" })
    });
    await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "operator" },
      body: JSON.stringify({ prompt: "Fetch billing-api incident logs" })
    });
    await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
    });

    const viewerAuditRes = await fetch(`${gateway.baseUrl}/api/v1/audit`, {
      headers: { "X-Demo-Role": "viewer" }
    });
    assert.equal(viewerAuditRes.status, 200);
    const viewerAudit = (await viewerAuditRes.json()) as {
      scope: string;
      events: Array<{ sub: string }>;
    };
    assert.equal(viewerAudit.scope, "self");
    assert.equal(viewerAudit.events.length, 1);
    assert.ok(viewerAudit.events.every((e) => e.sub === "demo-viewer"));

    const adminAuditRes = await fetch(`${gateway.baseUrl}/api/v1/audit`, {
      headers: { "X-Demo-Role": "admin" }
    });
    assert.equal(adminAuditRes.status, 200);
    const adminAudit = (await adminAuditRes.json()) as {
      scope: string;
      events: Array<{ sub: string }>;
    };
    assert.equal(adminAudit.scope, "organization");
    assert.equal(adminAudit.events.length, 3);
  });

  it("Validates input strictly (empty prompt, unknown tool, invalid service, malformed JSON, 404)", async () => {
    gateway.rateLimiter.reset();

    const emptyPrompt = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: JSON.stringify({ prompt: "   " })
    });
    assert.equal(emptyPrompt.status, 400);

    const unknownTool = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: JSON.stringify({ prompt: "Run something", requestedTool: "drop_all_tables" })
    });
    assert.equal(unknownTool.status, 400);

    const badService = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: JSON.stringify({ prompt: "Check health", targetService: "bad service; rm -rf /" })
    });
    assert.equal(badService.status, 400);

    const badJson = await fetch(`${gateway.baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
      body: "{not-valid-json"
    });
    assert.equal(badJson.status, 400);
    const badJsonBody = (await badJson.json()) as { error: string };
    assert.equal(badJsonBody.error, "INVALID_JSON");

    const notFound = await fetch(`${gateway.baseUrl}/api/v1/nonexistent`);
    assert.equal(notFound.status, 404);
    const notFoundBody = (await notFound.json()) as { error: string };
    assert.equal(notFoundBody.error, "NOT_FOUND");
  });
});

describe("AgentGate Gateway — OIDC Zero-Trust Fail-Closed Verification", () => {
  it("Fails closed when AUTH_MODE=oidc has no OIDC_JWKS_URI configured", async () => {
    const gw = await startServer({
      authMode: "oidc",
      oidcJwksUri: ""
    });

    try {
      // X-Demo-Role must be completely ignored in OIDC mode
      const demoAttempt = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Demo-Role": "admin" },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(demoAttempt.status, 401);

      const bearerAttempt = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer fake.jwt.token"
        },
        body: JSON.stringify({ prompt: "Check edge-proxy service health" })
      });
      assert.equal(bearerAttempt.status, 500);
      const body = (await bearerAttempt.json()) as { error: string };
      assert.equal(body.error, "OIDC_NOT_CONFIGURED");
    } finally {
      await gw.close();
    }
  });

  it("Verifies real RS256 JWKS signatures, enforces issuer/audience, and applies least-privilege roles/scopes", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "agentgate-test-key-1";
    jwk.alg = "RS256";
    jwk.use = "sig";

    const jwksServer = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise<void>((resolve) => jwksServer.listen(0, "127.0.0.1", resolve));
    const jwksAddr = jwksServer.address();
    if (!jwksAddr || typeof jwksAddr === "string") {
      throw new Error("Failed to bind JWKS test server");
    }
    const jwksUri = `http://127.0.0.1:${jwksAddr.port}/.well-known/jwks.json`;

    const gw = await startServer({
      authMode: "oidc",
      oidcJwksUri: jwksUri,
      oidcIssuer: "https://api.asgardeo.io/t/hyperii/oauth2/token",
      oidcAudience: "agentgate-api"
    });

    try {
      // 1. Invalid / malformed JWT -> 401
      const invalidRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer not-a-real-jwt"
        },
        body: JSON.stringify({ prompt: "Check edge-proxy service health" })
      });
      assert.equal(invalidRes.status, 401);

      // 2. Valid JWT with Asgardeo-prefixed role "Application/operator" -> 200 on medium-risk, 403 on high-risk
      const operatorToken = await new SignJWT({
        sub: "asgardeo-user-42",
        email: "ops@hyperii.io",
        groups: ["Application/operator"],
        scope: "openid profile"
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const opsOk = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${operatorToken}`
        },
        body: JSON.stringify({ prompt: "Fetch billing-api incident logs" })
      });
      assert.equal(opsOk.status, 200);
      const opsOkBody = (await opsOk.json()) as { actor: { sub: string; roles: string[] } };
      assert.equal(opsOkBody.actor.sub, "asgardeo-user-42");
      assert.deepEqual(opsOkBody.actor.roles, ["operator"]);

      const opsDenied = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${operatorToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(opsDenied.status, 403);

      // 3. Valid JWT with NO roles and NO matching scope -> 403 (Zero-Trust least privilege)
      const zeroPrivToken = await new SignJWT({
        sub: "guest-user-99",
        scope: "openid"
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const guestRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${zeroPrivToken}`
        },
        body: JSON.stringify({ prompt: "Check edge-proxy service health" })
      });
      assert.equal(guestRes.status, 403);
      const guestBody = (await guestRes.json()) as { error: string; hint?: string };
      assert.equal(guestBody.error, "POLICY_DENIED");
      assert.match(guestBody.hint ?? "", /Choreo IAM Access Token attributes/i);

      // 4. Comma-separated roles string ("viewer, operator") & prefixed admin ("Application/admin")
      const commaRolesToken = await new SignJWT({
        sub: "choreo-comma-ops",
        roles: "viewer, operator"
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const commaRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${commaRolesToken}`
        },
        body: JSON.stringify({ prompt: "Fetch billing-api incident logs" })
      });
      assert.equal(commaRes.status, 200);
      const commaBody = (await commaRes.json()) as { actor: { roles: string[] } };
      assert.deepEqual(commaBody.actor.roles, ["viewer", "operator"]);

      const prefixedAdminToken = await new SignJWT({
        sub: "choreo-prefixed-admin",
        roles: ["Application/admin"]
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const prefixedAdminRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${prefixedAdminToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(prefixedAdminRes.status, 200);

      // 5. Cross-app token rejection (valid sig & iss, wrong aud -> 401)
      const wrongAudToken = await new SignJWT({
        sub: "other-app-admin",
        roles: ["admin"]
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("different-choreo-client-id")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const wrongAudRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${wrongAudToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(wrongAudRes.status, 401);

      // 6. Wrong issuer rejection -> 401
      const wrongIssToken = await new SignJWT({
        sub: "spoofed-issuer-admin",
        roles: ["admin"]
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://evil-idp.example.com")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const wrongIssRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${wrongIssToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(wrongIssRes.status, 401);

      // 7. Missing sub claim rejected -> 401
      const missingSubToken = await new SignJWT({
        roles: ["admin"]
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      const missingSubRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${missingSubToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(missingSubRes.status, 401);

      // 8. Expired JWT -> 401
      const expiredToken = await new SignJWT({
        sub: "expired-admin",
        roles: ["admin"]
      })
        .setProtectedHeader({ alg: "RS256", kid: "agentgate-test-key-1" })
        .setIssuer("https://api.asgardeo.io/t/hyperii/oauth2/token")
        .setAudience("agentgate-api")
        .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(privateKey);

      const expiredRes = await fetch(`${gw.baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${expiredToken}`
        },
        body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
      });
      assert.equal(expiredRes.status, 401);
    } finally {
      await gw.close();
      await new Promise<void>((resolve, reject) =>
        jwksServer.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });
});
