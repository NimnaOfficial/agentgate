import type { ThunderIDBrowserClient } from "@thunderid/browser";

export interface ChoreoOidcConfig {
  baseUrl: string;
  clientId: string;
  redirectUri: string;
  configured: boolean;
  missingVars: string[];
}

export interface ChoreoSessionResult {
  signedIn: boolean;
  accessToken: string | null;
  error?: string;
}

export function getChoreoOidcConfig(): ChoreoOidcConfig {
  const baseUrl = (import.meta.env.VITE_CHOREO_IAM_BASE_URL ?? "").trim().replace(/\/$/, "");
  const clientId = (import.meta.env.VITE_CHOREO_CLIENT_ID ?? "").trim();
  const envRedirect = (import.meta.env.VITE_CHOREO_REDIRECT_URI ?? "").trim();
  const redirectUri =
    envRedirect || (typeof window !== "undefined" ? window.location.origin : "http://localhost:5173");

  const missingVars: string[] = [];
  if (!baseUrl) missingVars.push("VITE_CHOREO_IAM_BASE_URL");
  if (!clientId) missingVars.push("VITE_CHOREO_CLIENT_ID");

  return {
    baseUrl,
    clientId,
    redirectUri,
    configured: missingVars.length === 0,
    missingVars
  };
}

let clientPromise: Promise<ThunderIDBrowserClient> | null = null;
let callbackOrRestorePromise: Promise<ChoreoSessionResult> | null = null;

async function getClient(): Promise<ThunderIDBrowserClient> {
  const cfg = getChoreoOidcConfig();
  if (!cfg.configured) {
    throw new Error(`Choreo IAM OIDC not configured (missing: ${cfg.missingVars.join(", ")})`);
  }

  if (!clientPromise) {
    clientPromise = (async () => {
      // Lazy-load @thunderid/browser into a separate async chunk to keep initial bundle lean
      const { ThunderIDBrowserClient: ClientCtor } = await import("@thunderid/browser");
      const client = new ClientCtor();
      await client.initialize({
        baseUrl: cfg.baseUrl,
        clientId: cfg.clientId,
        afterSignInUrl: cfg.redirectUri,
        afterSignOutUrl: cfg.redirectUri,
        scopes: ["openid", "profile", "email", "roles"],
        enablePKCE: true,
        storage: "sessionStorage",
        sendCookiesInRequests: false,
        endpoints: {
          wellKnown: `${cfg.baseUrl}/.well-known/openid-configuration`
        }
      });
      return client;
    })().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }

  return clientPromise;
}

export function hasOAuthCallbackParams(search = window.location.search): boolean {
  const params = new URLSearchParams(search);
  return params.has("code") || params.has("error");
}

function hasStoredThunderSession(): boolean {
  try {
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && /thunderid|asgardeo|session_data/i.test(key)) {
        return true;
      }
    }
  } catch {
    // Ignore storage restrictions
  }
  return false;
}

function cleanAuthCallbackUrl(): void {
  if (typeof window === "undefined") return;
  const cleanPath =
    window.location.pathname === "/auth/callback" ? "/" : window.location.pathname;
  window.history.replaceState({}, document.title, cleanPath);
}

/**
 * Completes an OAuth2 PKCE redirect callback (`?code=...`) or restores an existing
 * Choreo IAM session from sessionStorage without loading the SDK unnecessarily on cold visits.
 *
 * Memoized as a single in-flight promise so React StrictMode double-effects never invoke
 * `client.signIn({ callOnlyOnRedirect: true })` twice concurrently (which would strip `?code=`
 * on the first call and cause the second call to redirect back to the IdP in a loop).
 */
export function completeChoreoCallbackOrRestore(): Promise<ChoreoSessionResult> {
  if (!callbackOrRestorePromise) {
    callbackOrRestorePromise = runCallbackOrRestore();
  }
  return callbackOrRestorePromise;
}

async function runCallbackOrRestore(): Promise<ChoreoSessionResult> {
  const cfg = getChoreoOidcConfig();
  if (!cfg.configured) {
    return { signedIn: false, accessToken: null };
  }

  const isCallback = hasOAuthCallbackParams();
  if (isCallback) {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("error");
    if (oauthError) {
      const desc = params.get("error_description") ?? oauthError;
      cleanAuthCallbackUrl();
      return { signedIn: false, accessToken: null, error: desc };
    }
  } else if (!hasStoredThunderSession()) {
    return { signedIn: false, accessToken: null };
  }

  try {
    const client = await getClient();
    if (isCallback && hasOAuthCallbackParams()) {
      await client.signIn({ callOnlyOnRedirect: true });
      cleanAuthCallbackUrl();
    }

    const signedIn = await client.isSignedIn();
    if (!signedIn) {
      return { signedIn: false, accessToken: null };
    }

    const accessToken = await client.getAccessToken();
    return { signedIn: Boolean(accessToken), accessToken: accessToken || null };
  } catch (err) {
    if (isCallback) cleanAuthCallbackUrl();
    return {
      signedIn: false,
      accessToken: null,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export async function signInWithChoreo(): Promise<void> {
  const client = await getClient();
  await client.signIn();
}

export async function signOutFromChoreo(): Promise<void> {
  const cfg = getChoreoOidcConfig();
  if (!cfg.configured) return;
  try {
    const client = await getClient();
    const signedIn = await client.isSignedIn();
    if (signedIn) {
      await client.signOut();
    }
  } finally {
    clientPromise = null;
    callbackOrRestorePromise = null;
  }
}
