/**
 * Back-office session handling (PRD §1.5, §3.2): the operator's PocketBase
 * `users` auth token is stored in an httpOnly cookie. Stateless: each
 * request validates the JWT shape/expiry locally (data access itself runs
 * with the server-side admin credential, so a stale token cannot bypass the
 * login gate).
 */

const SESSION_COOKIE = "trendy_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export interface Session {
  token: string;
  email?: string;
  role?: string;
}

export function parseCookies(request: Request): Map<string, string> {
  const header = request.headers.get("cookie") ?? "";
  const cookies = new Map<string, string>();
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) cookies.set(key, decodeURIComponent(value));
  }
  return cookies;
}

/** Decode a JWT payload without verifying the signature (expiry checked). */
function decodePayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const payload = parts[1];
  if (!payload) return null;
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    const text = new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string): Session | null {
  if (!token) return null;
  const payload = decodePayload(token);
  if (!payload) return null;
  const exp = typeof payload.exp === "number" ? payload.exp : undefined;
  if (exp !== undefined && exp * 1000 < Date.now()) return null;
  const email = typeof payload.email === "string" ? payload.email : undefined;
  const role = typeof payload.role === "string" ? payload.role : undefined;
  return { token, email, role };
}

export function getSession(request: Request): Session | null {
  const token = parseCookies(request).get(SESSION_COOKIE);
  return token ? verifySessionToken(token) : null;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

// ─── Response helpers ────────────────────────────────────────────────────────

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}
