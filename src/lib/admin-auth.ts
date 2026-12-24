import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_SESSION_COOKIE = "mati_ops_admin";
const SESSION_PAYLOAD = "admin:v1";

function getAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE || "1234";
}

function getSigningSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || `dev-salt:${getAdminPasscode()}`;
}

export function createAdminSessionToken(): string {
  return createHmac("sha256", getSigningSecret())
    .update(SESSION_PAYLOAD)
    .digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyAdminPasscode(input: string): boolean {
  return safeEqual(input.trim(), getAdminPasscode());
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  return safeEqual(token, createAdminSessionToken());
}
