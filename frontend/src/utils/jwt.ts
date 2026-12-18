import type { DecodedJwtInfo } from "../types.ts";

function decodeBase64Url(segment: string): Record<string, unknown> | null {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const jsonText = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(jsonText);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function extractRoles(payload: Record<string, unknown>): string[] {
  const realmAccess = payload.realm_access as { roles?: unknown } | undefined;
  const sources: unknown[] = [
    payload.roles,
    payload.groups,
    payload.role,
    realmAccess?.roles
  ];
  const out = new Set<string>();
  for (const src of sources) {
    if (Array.isArray(src)) {
      for (const item of src) {
        if (typeof item === "string" && item.trim()) {
          out.add(item.trim());
        }
      }
    } else if (typeof src === "string") {
      for (const token of src.split(/[\s,]+/)) {
        if (token) out.add(token);
      }
    }
  }
  return Array.from(out);
}

function extractScopes(payload: Record<string, unknown>): string[] {
  const out = new Set<string>();
  if (typeof payload.scope === "string") {
    for (const s of payload.scope.split(/\s+/)) {
      if (s) out.add(s);
    }
  }
  if (Array.isArray(payload.scp)) {
    for (const s of payload.scp) {
      if (typeof s === "string" && s.trim()) out.add(s.trim());
    }
  } else if (typeof payload.scp === "string") {
    for (const s of payload.scp.split(/\s+/)) {
      if (s) out.add(s);
    }
  }
  return Array.from(out);
}

export function inspectJwt(rawToken: string): DecodedJwtInfo | null {
  const token = rawToken.trim().replace(/^Bearer\s+/i, "");
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3) {
    return {
      validFormat: false,
      header: null,
      payload: null,
      sub: null,
      iss: null,
      aud: null,
      email: null,
      exp: null,
      iat: null,
      scopes: [],
      roles: []
    };
  }

  const header = decodeBase64Url(parts[0]);
  const payload = decodeBase64Url(parts[1]);

  if (!header || !payload) {
    return {
      validFormat: false,
      header: null,
      payload: null,
      sub: null,
      iss: null,
      aud: null,
      email: null,
      exp: null,
      iat: null,
      scopes: [],
      roles: []
    };
  }

  const aud =
    typeof payload.aud === "string"
      ? payload.aud
      : Array.isArray(payload.aud)
        ? payload.aud.map(String).join(", ")
        : null;

  return {
    validFormat: true,
    header,
    payload,
    sub: typeof payload.sub === "string" ? payload.sub : null,
    iss: typeof payload.iss === "string" ? payload.iss : null,
    aud,
    email: typeof payload.email === "string" ? payload.email : null,
    exp: typeof payload.exp === "number" ? payload.exp : null,
    iat: typeof payload.iat === "number" ? payload.iat : null,
    scopes: extractScopes(payload),
    roles: extractRoles(payload)
  };
}

export function formatExpiryCountdown(expEpochSec: number | null, nowMs: number): {
  status: "VALID" | "EXPIRED" | "NO_EXP";
  label: string;
} {
  if (expEpochSec === null) {
    return { status: "NO_EXP", label: "No exp claim" };
  }
  const diffSec = Math.floor(expEpochSec - nowMs / 1000);
  const absSec = Math.abs(diffSec);
  const hours = Math.floor(absSec / 3600);
  const mins = Math.floor((absSec % 3600) / 60);
  const secs = absSec % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || hours > 0) parts.push(`${mins}m`);
  parts.push(`${secs}s`);
  const span = parts.join(" ");

  if (diffSec > 0) {
    return { status: "VALID", label: `VALID · ${span} left` };
  }
  return { status: "EXPIRED", label: `EXPIRED · ${span} ago` };
}
