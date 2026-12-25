import { readBoundedJson, RequestJsonError } from "@/lib/request-json";
import { jsonRequestStatus } from "@/lib/request-security";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getSessionCookieOptions,
  STAFF_SESSION_COOKIE,
} from "@/lib/auth";

export async function POST(request: Request) {
  const status = jsonRequestStatus(request);
  if (status) return NextResponse.json({ error: "Solicitud no permitida." }, { status });
  let body: unknown;
  try { body = await readBoundedJson(request, 1024); }
  catch (error) { return NextResponse.json({ error: (error as RequestJsonError).message }, { status: (error as RequestJsonError).status }); }
  const scope = body && typeof body === "object" && "scope" in body ? body.scope : undefined;
  if (scope !== "staff" && scope !== "admin" && scope !== "all") {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, cleared: scope });
  const clearedOptions = getSessionCookieOptions(0);

  if (scope === "staff" || scope === "all") {
    response.cookies.set(STAFF_SESSION_COOKIE, "", clearedOptions);
  }
  if (scope === "admin" || scope === "all") {
    response.cookies.set(ADMIN_SESSION_COOKIE, "", clearedOptions);
  }

  return response;
}
