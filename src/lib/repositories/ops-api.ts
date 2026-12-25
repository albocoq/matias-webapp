import "server-only";
import { readBoundedJson, RequestJsonError } from "@/lib/request-json";
import { isRecord, MAX_OPS_BYTES, validateOpsPayload } from "./ops-validation";
import { jsonRequestStatus, productionConfigurationReady } from "@/lib/request-security";
import { type NextRequest } from "next/server";
import { getCookieName, verifySessionToken, type AuthRole } from "@/lib/auth";
import { actionRole, type OpsAction } from "./ops-actions";
import { getCafeDateKey } from "@/lib/shift-reset";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function handleOpsRequest(request: NextRequest, role: AuthRole) {
  if (!productionConfigurationReady()) return reply({ error: "Configuración de producción incompleta." }, 503);
  if (!await verifySessionToken(role, request.cookies.get(getCookieName(role))?.value)) {
    return reply({ error: "Acceso denegado." }, 401);
  }
  if (process.env.NEXT_PUBLIC_DATA_PROVIDER !== "supabase") {
    return reply({ error: "Supabase no está habilitado." }, 503);
  }
  const status = jsonRequestStatus(request);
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

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return reply({ error: "Falta la configuración de Supabase." }, 503);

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
    if (response.ok) return reply({ data: await response.json() });
    const error = await response.json().catch(() => ({}));
    if (error.code === "PT409" || error.code === "PT400") {
      return reply({ error: error.message }, error.code === "PT409" ? 409 : 400);
    }
    if (error.code === "23505") return reply({ error: "Ya existe un registro con ese nombre o identificador." }, 409);
    if (/^(22|23)/.test(error.code)) return reply({ error: "Los datos enviados no son válidos." }, 400);
    return reply({ error: "No se pudo acceder a los datos del local." }, 502);
  } catch {
    return reply({ error: "No se pudo conectar con Supabase." }, 503);
  }
}
