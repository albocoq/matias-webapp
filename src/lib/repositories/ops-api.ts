import "server-only";
import { readBoundedJson, RequestJsonError } from "@/lib/request-json";
import { isHomeSummary, isRecord, MAX_OPS_BYTES, validateOpsPayload } from "./ops-validation";
import { jsonRequestStatus } from "@/lib/request-security";
import { originConfiguration, productionConfigurationIssues, providerIssues, supabaseIssues, supabaseUrl } from "@/lib/config-validation";
import { configurationError } from "@/lib/config-diagnostics";
import { type NextRequest } from "next/server";
import { getCookieName, verifySessionToken, type AuthRole } from "@/lib/auth";
import { actionRole, type OpsAction } from "./ops-actions";
import { getCafeDateKey } from "@/lib/shift-reset";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function handleOpsRequest(request: NextRequest, role: AuthRole) {
  const production = process.env.NODE_ENV === "production";
  const issues = production ? productionConfigurationIssues() : [];
  if (issues.length) return reply(configurationError("ops-api", issues), 503);
  if (!await verifySessionToken(role, request.cookies.get(getCookieName(role))?.value)) {
    return reply({ error: "Acceso denegado.", code: "AUTH_REQUIRED" }, 401);
  }
  if (process.env.NEXT_PUBLIC_DATA_PROVIDER !== "supabase") {
    return reply(configurationError("ops-api", providerIssues()), 503);
  }
  const status = jsonRequestStatus(request);
  if (status === 503) return reply(configurationError("ops-api", originConfiguration(production, request.url).issues), 503);
  if (status) return reply({ error: status === 415 ? "Se requiere JSON." : "Origen no permitido." }, status);
  let body: unknown;
  try { body = await readBoundedJson(request, MAX_OPS_BYTES); }
  catch (error) { return reply({ error: (error as RequestJsonError).message }, (error as RequestJsonError).status); }
  if (!isRecord(body) || typeof body.action !== "string" || !Object.hasOwn(actionRole, body.action) ||
      actionRole[body.action as OpsAction] !== role ||
      !isRecord(body.payload)) {
    return reply({ error: "Operación no permitida." }, 400);
  }

  const validation = validateOpsPayload(body.action as OpsAction, body.payload);
  if (validation) return reply({ error: validation }, 400);

  const url = supabaseUrl();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return reply(configurationError("ops-api", supabaseIssues(production)), 503);

  try {
    const day = getCafeDateKey();
    if ("dateKey" in body.payload && body.payload.dateKey !== day) {
      return reply({ error: "La fecha del turno ha cambiado. Vuelve a cargar los datos." }, 409);
    }
    const response = await fetch(new URL(`/rest/v1/rpc/silvestre_${role}`, url), {
      method: "POST",
      headers: { apikey: secret, "Content-Type": "application/json" },
      body: JSON.stringify({ action: body.action, payload: body.payload, service_day: day }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      const data: unknown = await response.json();
      if (body.action === "getHomeSummary" && !isHomeSummary(data)) {
        return reply({ error: "No se pudieron leer los datos del inicio.", code: "DATABASE_UNAVAILABLE" }, 502);
      }
      return reply({ data });
    }
    const error = await response.json().catch(() => ({}));
    if (error.code === "PT409" || error.code === "PT400") {
      return reply({ error: error.message }, error.code === "PT409" ? 409 : 400);
    }
    if (error.code === "23505") return reply({ error: "Ya existe un registro con ese nombre o identificador." }, 409);
    if (/^(22|23)/.test(error.code)) return reply({ error: "Los datos enviados no son válidos." }, 400);
    return reply({ error: "No se pudo acceder a los datos del local.", code: "DATABASE_UNAVAILABLE" }, 502);
  } catch {
    return reply({ error: "No se pudo conectar con Supabase.", code: "DATABASE_UNAVAILABLE" }, 503);
  }
}
