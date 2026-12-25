export type AuthRole = "staff" | "admin";

export const STAFF_SESSION_COOKIE = "silvestre_staff";
export const ADMIN_SESSION_COOKIE = "silvestre_admin";

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export const ADMIN_SESSION_MAX_AGE_SECONDS = 30 * 60;

export function sessionMaxAge(role: AuthRole) {
  return role === "admin" ? ADMIN_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS;
}

const encoder = new TextEncoder();

export function getCookieName(role: AuthRole): string {
  return role === "admin" ? ADMIN_SESSION_COOKIE : STAFF_SESSION_COOKIE;
}

export function getSessionCookieOptions(
  maxAge: number = SESSION_MAX_AGE_SECONDS,
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

function getExpectedPin(role: AuthRole): string | null {
  const value =
    role === "admin"
      ? process.env.ADMIN_ACCESS_PIN
      : process.env.STAFF_ACCESS_PIN;
  if (!value || !/^[0-9]{4,12}$/.test(value)) return null;
  if (process.env.NODE_ENV === "production" && value.length < (role === "admin" ? 8 : 6)) return null;
  const other = role === "admin" ? process.env.STAFF_ACCESS_PIN : process.env.ADMIN_ACCESS_PIN;
  return value !== other ? value : null;
}

function getCookieSecret(): string | null {
  const secret = process.env.AUTH_COOKIE_SECRET;
  if (!secret) return null;
  // Production expects 32 random bytes encoded as hexadecimal.
  if (process.env.NODE_ENV === "production" &&
      (!/^[a-fA-F0-9]{64}$/.test(secret) || new Set(secret.toLowerCase()).size < 8)) return null;
  return secret;
}

export function isAuthConfigured(role: AuthRole): boolean {
  return getExpectedPin(role) !== null && getCookieSecret() !== null &&
    (process.env.NODE_ENV !== "production" ||
      (getExpectedPin("staff") !== null && getExpectedPin("admin") !== null));
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return new Uint8Array(signature);
}

export async function verifyPin(
  role: AuthRole,
  input: string,
): Promise<boolean> {
  const secret = getCookieSecret();
  const expectedPin = getExpectedPin(role);
  if (!secret || !expectedPin || !isAuthConfigured(role)) return false;

  const trimmed = input.trim();
  if (!/^[0-9]{4,12}$/.test(trimmed)) return false;

  const [inputDigest, expectedDigest] = await Promise.all([
    hmacSha256(secret, `pin:${role}:${trimmed}`),
    hmacSha256(secret, `pin:${role}:${expectedPin}`),
  ]);
  return constantTimeEqual(inputDigest, expectedDigest);
}

export async function createSessionToken(
  role: AuthRole,
  nowMs: number = Date.now(),
): Promise<string> {
  const secret = getCookieSecret();
  if (!secret || !isAuthConfigured(role)) {
    throw new Error("AUTH_COOKIE_SECRET is not configured");
  }
  const exp = Math.floor(nowMs / 1000) + sessionMaxAge(role);
  const payload = `${role === "admin" ? "admin-v2" : role}.${exp}`;
  const sigBytes = await hmacSha256(secret, payload);
  return `${payload}.${bytesToBase64Url(sigBytes)}`;
}

export async function verifySessionToken(
  role: AuthRole,
  token: string | undefined,
  nowMs: number = Date.now(),
): Promise<boolean> {
  const secret = getCookieSecret();
  if (!secret || !token || !isAuthConfigured(role)) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [tokenRole, expStr, sigStr] = parts;
  if (tokenRole !== (role === "admin" ? "admin-v2" : role) || !expStr || !sigStr) return false;
  if (!/^\d+$/.test(expStr)) return false;

  const exp = Number(expStr);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isSafeInteger(exp) || exp <= nowSec || exp > nowSec + sessionMaxAge(role)) return false;

  const providedSig = base64UrlToBytes(sigStr);
  if (!providedSig) return false;

  const expectedSig = await hmacSha256(secret, `${tokenRole}.${expStr}`);
  return constantTimeEqual(providedSig, expectedSig);
}

export function sanitizeNextPath(
  next: string | null | undefined,
  fallback: string = "/",
): string {
  if (!next || typeof next !== "string") return fallback;
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || /[\\\u0000-\u0020\u007f]/.test(trimmed) || trimmed.startsWith("//")) return fallback;
  const base = "https://silvestre.invalid";
  const parsed = new URL(trimmed, base);
  if (parsed.origin !== base || parsed.pathname.startsWith("//")) return fallback;
  return parsed.pathname + parsed.search + parsed.hash;
}
