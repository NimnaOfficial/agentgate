import "dotenv/config";
import { createApp } from "./app.js";
import { isOidcConfigured } from "./auth.js";

const { app, config } = createApp();

if (config.authMode === "oidc" && !isOidcConfigured(config)) {
  console.warn(
    "[AgentGate] WARNING: AUTH_MODE=oidc but OIDC_JWKS_URI is empty or invalid. Protected routes will fail closed with 500/401 until configured."
  );
} else if (config.authMode === "demo") {
  console.warn(
    "[AgentGate] NOTICE: Running in local DEMO mode (X-Demo-Role enabled). Switch AUTH_MODE=oidc before cloud deployment."
  );
}

const server = app.listen(config.port, "0.0.0.0", () => {
  console.log(
    `[AgentGate] v${config.serviceVersion} listening on http://0.0.0.0:${config.port} (AUTH_MODE=${config.authMode}, OIDC_CONFIGURED=${isOidcConfigured(config)})`
  );
});

function shutdown(signal: string) {
  console.log(`[AgentGate] Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
