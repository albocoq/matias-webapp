import "server-only";
import { type NextRequest } from "next/server";
import { getCookieName, verifySessionToken, type AuthRole } from "@/lib/auth";
import { actionRole, type OpsAction } from "./ops-actions";
import { getCafeDateKey } from "@/lib/shift-reset";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function handleOpsRequest(request: NextRequest, role: AuthRole) {
  if (!await verifySessionToken(role, request.cookies.get(getCookieName(role))?.value)) {
    return reply({ error: "Acceso denegado." }, 401);
  }
  if (process.env.NEXT_PUBLIC_DATA_PROVIDER !== "supabase") {
    return reply({ error: "Supabase no está habilitado." }, 503);
  }
  // JSON-only POST and same-origin requests keep cookie-authenticated writes off other sites.
  const origin = request.headers.get("origin");
  if ((origin && origin !== request.nextUrl.origin) ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Origen no permitido." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return reply({ error: "Se requiere JSON." }, 415);
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body.action !== "string" || !Object.hasOwn(actionRole, body.action) ||
      actionRole[body.action as OpsAction] !== role ||
      !body.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
    return reply({ error: "Operación no permitida." }, 400);
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return reply({ error: "Falta la configuración de Supabase." }, 503);

  try {
    const day = getCafeDateKey(new Date(), process.env.CAFE_TIME_ZONE || "Europe/Madrid");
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
