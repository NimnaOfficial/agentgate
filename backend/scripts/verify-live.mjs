#!/usr/bin/env node
/**
 * AgentGate Live Gateway Verification CLI (Zero dependencies, Node 20+)
 *
 * Usage:
 *   node backend/scripts/verify-live.mjs --base-url http://localhost:8080
 *   node backend/scripts/verify-live.mjs --base-url https://<choreo-url> --token <ACCESS_JWT>
 */

function parseArgs(argv) {
  const out = { baseUrl: "http://localhost:8080", token: "", demoRole: "" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--base-url" && argv[i + 1]) {
      out.baseUrl = argv[++i].replace(/\/$/, "");
    } else if (arg === "--token" && argv[i + 1]) {
      out.token = argv[++i].trim().replace(/^Bearer\s+/i, "");
    } else if (arg === "--demo-role" && argv[i + 1]) {
      out.demoRole = argv[++i].trim();
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node backend/scripts/verify-live.mjs --base-url <URL> [--token <JWT>] [--demo-role <role>]"
      );
      process.exit(0);
    }
  }
  return out;
}

const { baseUrl, token, demoRole } = parseArgs(process.argv.slice(2));
const results = [];

async function check(name, fn) {
  try {
    const res = await fn();
    results.push({ name, pass: Boolean(res.pass), status: res.status, detail: res.detail ?? "" });
  } catch (err) {
    results.push({ name, pass: false, status: "ERR", detail: err instanceof Error ? err.message : String(err) });
  }
}

let healthBody = null;

await check("GET /api/v1/health", async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  healthBody = await res.json();
  const reqId = res.headers.get("x-request-id");
  const ok = res.status === 200 && healthBody.status === "ok" && Boolean(reqId);
  return {
    pass: ok,
    status: res.status,
    detail: `authMode=${healthBody.authMode}, oidcConfigured=${healthBody.oidcConfigured}, version=${healthBody.version}`
  };
});

await check("GET /api/v1/policies", async () => {
  const res = await fetch(`${baseUrl}/api/v1/policies`);
  const body = await res.json();
  const tools = Array.isArray(body.policies) ? body.policies.map((p) => p.name) : [];
  return {
    pass: res.status === 200 && tools.length === 3,
    status: res.status,
    detail: `tools=[${tools.join(", ")}]`
  };
});

await check("Unauthenticated POST /api/v1/agent/execute -> 401", async () => {
  const res = await fetch(`${baseUrl}/api/v1/agent/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
  });
  const body = await res.json();
  return {
    pass: res.status === 401 && body.error === "UNAUTHENTICATED",
    status: res.status,
    detail: `${body.error} (auditId=${String(body.auditId ?? "").slice(0, 8)})`
  };
});

await check("Tampered Bearer JWT -> 401 (or 500 if JWKS unconfigured)", async () => {
  const res = await fetch(`${baseUrl}/api/v1/agent/execute`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhdHRhY2tlciIsInJvbGVzIjpbImFkbWluIl19.forged_sig"
    },
    body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
  });
  const body = await res.json();
  const expected = healthBody?.oidcConfigured ? 401 : 500;
  return {
    pass: res.status === expected,
    status: res.status,
    detail: `${body.error}: ${String(body.message ?? "").slice(0, 68)}`
  };
});

if (healthBody?.authMode === "oidc") {
  await check("OIDC mode ignores X-Demo-Role -> 401", async () => {
    const res = await fetch(`${baseUrl}/api/v1/agent/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Demo-Role": "admin"
      },
      body: JSON.stringify({ prompt: "Revoke auth-gateway API key" })
    });
    return {
      pass: res.status === 401,
      status: res.status,
      detail: "X-Demo-Role rejected in AUTH_MODE=oidc"
    };
  });
}

if (token || demoRole) {
  const authHeaders = token
    ? { Authorization: `Bearer ${token}` }
    : { "X-Demo-Role": demoRole };

  for (const probe of [
    { tool: "get_service_health", prompt: "Check edge-proxy service health" },
    { tool: "query_incident_logs", prompt: "Fetch billing-api incident logs" },
    { tool: "revoke_api_key", prompt: "Revoke auth-gateway API key" }
  ]) {
    await check(`Authenticated execute (${probe.tool})`, async () => {
      const res = await fetch(`${baseUrl}/api/v1/agent/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ prompt: probe.prompt, requestedTool: probe.tool })
      });
      const body = await res.json();
      const validOutcome = res.status === 200 || res.status === 403 || res.status === 429;
      return {
        pass: validOutcome,
        status: res.status,
        detail:
          res.status === 200
            ? `ALLOWED (${body.reason}) rem=${res.headers.get("x-ratelimit-remaining")}`
            : `${body.error}: ${body.reason ?? body.message}${body.hint ? " [hint present]" : ""}`
      };
    });
  }

  await check("Authenticated GET /api/v1/audit", async () => {
    const res = await fetch(`${baseUrl}/api/v1/audit`, { headers: authHeaders });
    const body = await res.json();
    return {
      pass: res.status === 200 && (body.scope === "self" || body.scope === "organization"),
      status: res.status,
      detail: `scope=${body.scope}, subject=${body.subject}, count=${body.count}`
    };
  });
}

console.log(`\nAgentGate Live Verification — Target: ${baseUrl}`);
console.table(results);
const failed = results.filter((r) => !r.pass);
if (failed.length > 0) {
  console.error(`\nFAILED: ${failed.length} of ${results.length} checks failed.`);
  process.exit(1);
}
console.log(`\nALL ${results.length} LIVE CHECKS PASSED.`);
