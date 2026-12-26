import { jsonRequestStatus } from "@/lib/request-security";
import { originConfiguration, authConfigurationIssues } from "@/lib/config-validation";
import { configurationError } from "@/lib/config-diagnostics";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getSessionCookieOptions,
  STAFF_SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { handlePinLogin } from "@/lib/pin-login";

export async function GET() {
  const issues = process.env.NODE_ENV === "production" ? authConfigurationIssues(true) : [];
  if (issues.length) return NextResponse.json({ authenticated: false, ...configurationError("auth-staff", issues) }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  const store = await cookies();
  const token = store.get(STAFF_SESSION_COOKIE)?.value;
  const authenticated = await verifySessionToken("staff", token);
  return NextResponse.json({ authenticated }, { headers: { "Cache-Control": "private, no-store" } });
}

export function POST(request: Request) {
  return handlePinLogin(request, "staff");
}

export async function DELETE(request: Request) {
  const status = jsonRequestStatus(request);
  if (status === 503) return NextResponse.json(configurationError("auth-staff", originConfiguration(process.env.NODE_ENV === "production", request.url).issues), { status });
  if (status) return NextResponse.json({ error: "Solicitud no permitida." }, { status });
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(STAFF_SESSION_COOKIE, "", getSessionCookieOptions(0));
  return response;
}
