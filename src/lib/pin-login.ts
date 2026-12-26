import "server-only";
import { readBoundedJson, RequestJsonError, validPinInput } from "./request-json";
import { NextResponse } from "next/server";
import {
  createSessionToken,
  getCookieName,
  getSessionCookieOptions,
  verifyPin,
  sessionMaxAge,
  type AuthRole,
} from "./auth";
import { createHash } from "node:crypto";
import { jsonRequestStatus, trustedRequestSource } from "./request-security";
import { authConfigurationIssues, originConfiguration, productionConfigurationIssues, supabaseIssues, supabaseUrl, type ConfigIssue } from "./config-validation";
import { configurationError, trustedIngressError } from "./config-diagnostics";

const MAX_FAILURES = 5;
const WINDOW_SECONDS = 15 * 60;
const localAttempts = new Map<string, { failures: number; expiresAt: number }>();

// Local development uses a single-process counter. Supabase mode always uses
// the shared database counter, including when several server instances are running.
function recordLocalAttempt(role: AuthRole, source: string, correct: boolean): number {
  const key = role + ":" + source;
  const now = Date.now();
  const existing = localAttempts.get(key);
  const state = existing && existing.expiresAt > now ? existing : undefined;
  if (state && state.failures >= MAX_FAILURES) {
    return Math.ceil((state.expiresAt - now) / 1000);
  }
  if (correct) {
    localAttempts.delete(key);
    return 0;
  }
  const failures = (state?.failures ?? 0) + 1;
  const expiresAt = failures === MAX_FAILURES || !state
    ? now + WINDOW_SECONDS * 1000
    : state.expiresAt;
  localAttempts.set(key, { failures, expiresAt });
  return failures === MAX_FAILURES ? WINDOW_SECONDS : 0;
}

async function recordAttempt(role: AuthRole, source: string, correct: boolean): Promise<number> {
  if (process.env.NEXT_PUBLIC_DATA_PROVIDER !== "supabase") {
    if (process.env.NODE_ENV === "production") throw new Error("Missing Supabase configuration");
    return recordLocalAttempt(role, source, correct);
  }
  const url = supabaseUrl();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Missing Supabase configuration");

  const response = await fetch(new URL("/rest/v1/rpc/silvestre_pin_source_attempt", url), {
    method: "POST",
    headers: { apikey: secret, "Content-Type": "application/json" },
    body: JSON.stringify({ access_role: role, source_key: createHash("sha256").update(source).digest("hex"), is_correct: correct }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("PIN limiter unavailable");
  const retryAfter: unknown = await response.json();
  if (typeof retryAfter !== "number" || !Number.isInteger(retryAfter) || retryAfter < 0 || retryAfter > WINDOW_SECONDS) {
    throw new Error("Invalid PIN limiter response");
  }
  return retryAfter;
}

function failure(error: string, status: number, retryAfter?: number, code?: string) {
  return NextResponse.json({ authenticated: false, error, ...(code ? { code } : {}) }, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(retryAfter === undefined ? {} : { "Retry-After": String(retryAfter) }),
    },
  });
}

function configurationFailure(issues: ConfigIssue[]) {
  const error = configurationError("pin-login", issues);
  return failure(error.error, 503, undefined, error.code);
}

export async function handlePinLogin(request: Request, role: AuthRole) {
  const production = process.env.NODE_ENV === "production";
  const issues = production ? productionConfigurationIssues() : authConfigurationIssues(false, role);
  if (issues.length) return configurationFailure(issues);
  const status = jsonRequestStatus(request);
  if (status === 503) return configurationFailure(originConfiguration(production, request.url).issues);
  if (status) return failure(status === 415 ? "Se requiere JSON." : "Origen no permitido.", status);
  const source = trustedRequestSource(request);
  if (!source) {
    const error = trustedIngressError();
    return failure(error.error, 503, undefined, error.code);
  }
  let body: unknown;
  try { body = await readBoundedJson(request, 1024); }
  catch (error) { return failure((error as RequestJsonError).message, (error as RequestJsonError).status); }
  if (!body || typeof body !== "object" || !("pin" in body) || !validPinInput(body.pin)) {
    return failure("Introduce un PIN numérico de 4 a 12 dígitos.", 400);
  }

  try {
    const correct = await verifyPin(role, body.pin);
    let retryAfter: number;
    try {
      retryAfter = await recordAttempt(role, source, correct);
    } catch {
      const issues = production ? productionConfigurationIssues() :
        process.env.NEXT_PUBLIC_DATA_PROVIDER === "supabase" ? supabaseIssues(false) : [];
      if (issues.length) return configurationFailure(issues);
      return failure("No se pudo verificar el código. Inténtalo de nuevo más tarde.", 503, undefined, "DATABASE_UNAVAILABLE");
    }
    if (retryAfter > 0) {
      const minutes = Math.ceil(retryAfter / 60);
      return failure(`Demasiados intentos. Vuelve a intentarlo en ${minutes} min.`, 429, retryAfter);
    }
    if (!correct) {
      return failure(role === "admin" ? "Código de administración incorrecto." : "Código incorrecto.", 401, undefined, "AUTH_INVALID");
    }
    const token = await createSessionToken(role);
    const response = NextResponse.json({ authenticated: true }, {
      headers: { "Cache-Control": "private, no-store" },
    });
    response.cookies.set(getCookieName(role), token, getSessionCookieOptions(sessionMaxAge(role)));
    return response;
  } catch {
    const issues = production ? productionConfigurationIssues() : authConfigurationIssues(false, role);
    if (issues.length) return configurationFailure(issues);
    return failure("No se pudo verificar el código. Inténtalo de nuevo más tarde.", 503, undefined, "AUTH_SERVICE_UNAVAILABLE");
  }
}
