import { jsonRequestStatus } from "@/lib/request-security";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getSessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth";
import { handlePinLogin } from "@/lib/pin-login";

export async function GET() {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  const authenticated = await verifySessionToken("admin", token);
  return NextResponse.json({ authenticated });
}

export function POST(request: Request) {
  return handlePinLogin(request, "admin");
}

export async function DELETE(request: Request) {
  const status = jsonRequestStatus(request);
  if (status) return NextResponse.json({ error: "Solicitud no permitida." }, { status });
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", getSessionCookieOptions(0));
  return response;
}
