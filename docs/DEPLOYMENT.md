# AgentGate — Production Deployment & Operations Runbook

This runbook covers end-to-end production deployment of **AgentGate** with **Choreo Cloud IAM (ThunderID OIDC)**, **Choreo API Management Cloud Gateway**, and containerized/SPA hosting (**Choreo Cloud**, **Render**, and **Vercel**).

---

## 1. Configure Choreo Cloud IAM (ThunderID OIDC)

1. **Create an SPA Application** in your Choreo Cloud IAM environment and record:
   - **Issuer URL**: `https://<env>-iam.dp1.us.cloud.choreolabs.io` (no trailing slash)
   - **Discovery URL**: `https://<env>-iam.dp1.us.cloud.choreolabs.io/.well-known/openid-configuration`
   - **JWKS URL**: `https://<env>-iam.dp1.us.cloud.choreolabs.io/oauth2/jwks`
   - **Client ID**: `<YOUR_CHOREO_CLIENT_ID>` (used as both `VITE_CHOREO_CLIENT_ID` and backend `OIDC_AUDIENCE`)
2. **Expose Access Token Claims**:
   - Under the application's **Token / Access Token Attributes**, enable **`roles`** and **`email`** so they are embedded in the signed Access JWT.
3. **Create RBAC Roles & Test Users**:
   - Create three roles: `viewer`, `operator`, and `admin`.
   - Assign distinct test accounts to each role to verify `200`/`403` and `self`/`organization` audit isolation.
4. **Configure Redirects & CORS** (at both App-level and Org-level **Configurations → CORS**):
   - **Authorized Redirect URIs**: `http://localhost:5173`, `https://<YOUR_FRONTEND_DOMAIN>`
   - **Post-Logout Redirect URIs**: `http://localhost:5173`, `https://<YOUR_FRONTEND_DOMAIN>`
   - **Allowed Origins (CORS)**: `http://localhost:5173`, `https://<YOUR_FRONTEND_DOMAIN>`
5. **Deploy IAM to Development** and verify live discovery & CORS:
   ```bash
   curl -i -s -H "Origin: https://<YOUR_FRONTEND_DOMAIN>" \
     "https://<env>-iam.dp1.us.cloud.choreolabs.io/.well-known/openid-configuration"
   # Expect: HTTP 200 + access-control-allow-origin: https://<YOUR_FRONTEND_DOMAIN>
   ```

---

## 2. Deploy the Backend Service (`backend/`)

AgentGate's backend ships a hardened multi-stage [`backend/Dockerfile`](../backend/Dockerfile) running as numeric non-root **`USER 10001`** with a built-in `HEALTHCHECK` probing `/api/v1/health`.

### Option A — Choreo Cloud Container Service
- **Component Type**: Service (Dockerfile)
- **Build Context**: `backend/` | **Dockerfile**: `backend/Dockerfile`
- **Container Port**: `8080` | **Health Probe**: `GET /api/v1/health`
- **OpenAPI Contract**: `backend/openapi.yaml`

### Option B — Render Docker Web Service
- **Service Type**: Web Service (`Docker`)
- **Root Directory**: `backend`
- **Health Check Path**: `/api/v1/health`
- *(Note: Render injects `PORT` automatically; `server.ts` binds `0.0.0.0:${PORT}`.)*

### Required Production Environment Variables

| Variable | Required | Value / Example |
| --- | :---: | --- |
| `NODE_ENV` | ✅ | `production` |
| `AUTH_MODE` | ✅ | `oidc` *(never deploy `demo`)* |
| `OIDC_ISSUER` | ✅ | `https://<env>-iam.dp1.us.cloud.choreolabs.io` |
| `OIDC_JWKS_URI` | ✅ | `https://<env>-iam.dp1.us.cloud.choreolabs.io/oauth2/jwks` |
| `OIDC_AUDIENCE` | ✅ | `<YOUR_CHOREO_CLIENT_ID>` |
| `ALLOWED_ORIGINS` | ✅ | `http://localhost:5173,https://<YOUR_FRONTEND_DOMAIN>` *(no trailing slash)* |
| `RATE_LIMIT_MAX` | Optional | `10` |
| `RATE_LIMIT_WINDOW_MS` | Optional | `60000` |
| `AUDIT_BUFFER_SIZE` | Optional | `200` |
| `TRUST_PROXY` | Recommended | `true` |

---

## 3. Configure Choreo API Management Cloud Gateway (Recommended)

Fronting the backend origin with **Choreo API Management** provides Envoy edge governance, API lifecycle versioning, and **Choreo Insights** observability:

1. **Create & Import API**: Create a REST API backed by your deployed backend URL (e.g. `https://<your-render-service>.onrender.com`) using [`backend/openapi.yaml`](../backend/openapi.yaml).
2. **Enable Edge CORS (`OPTIONS` Preflight)**:
   - Under **Develop → Policies / CORS**, enable CORS for `https://<YOUR_FRONTEND_DOMAIN>` and `http://localhost:5173`.
   - Allow methods **`GET, POST, OPTIONS`**, allow headers **`Authorization, Content-Type, X-Demo-Role, X-Request-Id`**, and expose **`X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, X-Request-Id`**.
   - Ensure `OPTIONS` routes return **`HTTP 204`** (not Envoy `404`).
3. **Build & Deploy** the API to your active Cloud Gateway and copy the full Gateway Invoke URL (`$GW`, with no trailing slash).
4. **Verify Gateway Preflight**:
   ```bash
   curl -i -X OPTIONS "$GW/api/v1/agent/execute" \
     -H "Origin: https://<YOUR_FRONTEND_DOMAIN>" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: authorization,content-type"
   # Expect: HTTP 204 + access-control-allow-origin: https://<YOUR_FRONTEND_DOMAIN>
   ```

---

## 4. Deploy the Frontend Tactical HUD (`frontend/`)

Deploy `frontend/` on **Vercel** or **Choreo Web Application**:
- **Root Directory / Build Context**: `frontend`
- **Build Command**: `npm ci && npm run build`
- **Output Directory**: `dist`

### Build-Time Environment Variables

| Variable | Required | Value / Example |
| --- | :---: | --- |
| `VITE_API_BASE_URL` | ✅ | `https://<YOUR_CHOREO_GATEWAY_INVOKE_URL>` *(or backend origin URL)* |
| `VITE_CHOREO_IAM_BASE_URL` | ✅ | `https://<env>-iam.dp1.us.cloud.choreolabs.io` |
| `VITE_CHOREO_CLIENT_ID` | ✅ | `<YOUR_CHOREO_CLIENT_ID>` |
| `VITE_CHOREO_REDIRECT_URI` | Optional | `https://<YOUR_FRONTEND_DOMAIN>` *(defaults to `window.location.origin`)* |

> **Important:** Vite embeds `VITE_*` variables at build time. Always trigger a fresh rebuild/redeploy after changing any `VITE_*` variable.

---

## 5. 4-Layer Post-Deployment Verification

### Layer 1 & 2 — Unauthenticated Fail-Closed Proof (5/5 Checks)

```bash
node backend/scripts/verify-live.mjs --base-url "$GW"
```

Confirms `health 200 (authMode=oidc, oidcConfigured=true)`, `policies 200`, unauthenticated `401`, forged JWT `401 (signature verification failed)`, and `X-Demo-Role: admin` rejected `401`.

### Layer 3 — Live Browser OIDC Sign-In
Open `https://<YOUR_FRONTEND_DOMAIN>` in a fresh Incognito window:
1. Verify **`GATEWAY ONLINE`**, **`SERVER: OIDC · JWKS`**, and 3 tools in the Policy Registry.
2. Sign in with `viewer` → `get_service_health` (`200`), `revoke_api_key` (`403`), Audit `SCOPE: SELF`.
3. Sign out and sign in with `admin` → `revoke_api_key` (`200`), Audit `SCOPE: ORGANIZATION`, and `BURST 12X` → `429 RATE_LIMITED` + `Retry-After`.

### Layer 4 — Full 9/9 Authenticated CLI Proof & Choreo Insights

```bash
node backend/scripts/verify-live.mjs \
  --base-url "$GW" \
  --token "$CHOREO_ADMIN_ACCESS_TOKEN"
```

Open **Choreo API Management → Insights → API Insights** to verify `200`, `401`, `403`, and `429` telemetry is captured end-to-end.
