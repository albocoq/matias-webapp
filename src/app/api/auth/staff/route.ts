import { jsonRequestStatus } from "@/lib/request-security";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getSessionCookieOptions,
  STAFF_SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { handlePinLogin } from "@/lib/pin-login";

export async function GET() {
  const store = await cookies();
  const token = store.get(STAFF_SESSION_COOKIE)?.value;
  const authenticated = await verifySessionToken("staff", token);
  return NextResponse.json({ authenticated });
}

export function POST(request: Request) {
  return handlePinLogin(request, "staff");
}

export async function DELETE(request: Request) {
  const status = jsonRequestStatus(request);
  if (status) return NextResponse.json({ error: "Solicitud no permitida." }, { status });
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(STAFF_SESSION_COOKIE, "", getSessionCookieOptions(0));
  return response;
}
