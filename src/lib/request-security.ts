import { isIP } from "node:net";

export function applicationOrigin(requestUrl?: string): string | null {
  const configured = process.env.APP_ORIGIN;
  if (!configured && process.env.NODE_ENV === "production") return null;
  try {
    const url = new URL(configured || requestUrl || "");
    if (url.protocol !== "https:" && (process.env.NODE_ENV === "production" || url.protocol !== "http:")) return null;
    if (configured && (url.pathname !== "/" || url.search || url.hash || url.username || url.password)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function productionConfigurationReady(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    const database = new URL(url || "");
    return process.env.NEXT_PUBLIC_DATA_PROVIDER === "supabase" &&
      database.protocol === "https:" && !database.username && !database.password &&
      Boolean(process.env.SUPABASE_SECRET_KEY?.trim()) &&
      Boolean(applicationOrigin()) && validSourceHeader();
  } catch {
    return false;
  }
}

function validSourceHeader(): boolean {
  const name = process.env.TRUSTED_CLIENT_IP_HEADER;
  return Boolean(name && /^[a-z0-9-]+$/i.test(name));
}

export function jsonRequestStatus(request: Request): number | null {
  const trustedOrigin = applicationOrigin(request.url);
  if (!trustedOrigin) return 503;
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin !== trustedOrigin && (origin !== null || process.env.NODE_ENV === "production"))) return 403;
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return 415;
  return null;
}

// The deployment must overwrite this header at its trusted ingress and block direct access.
export function trustedRequestSource(request: Request): string | null {
  if (!validSourceHeader()) return process.env.NODE_ENV === "production" ? null : "development";
  const ip = request.headers.get(process.env.TRUSTED_CLIENT_IP_HEADER!)?.trim();
  if (!ip || !isIP(ip)) return null;
  if (isIP(ip) === 4) return ip;
  // Group IPv6 privacy addresses by /64 and normalize mapped IPv4 addresses.
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  if (canonical.startsWith("::ffff:")) {
    const parts = canonical.slice(7).split(":").map(part => parseInt(part, 16));
    if (parts.length === 2) return [parts[0]! >> 8, parts[0]! & 255, parts[1]! >> 8, parts[1]! & 255].join(".");
  }
  const [left, right] = canonical.split("::");
  const prefix = left ? left.split(":") : [];
  const suffix = right ? right.split(":") : [];
  const expanded = right === undefined ? prefix : [...prefix, ...Array(8 - prefix.length - suffix.length).fill("0"), ...suffix];
  return expanded.slice(0, 4).join(":") + "::/64";
}
