import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  createSessionToken,
  getSessionCookieOptions,
  isAuthConfigured,
  verifyPin,
  verifySessionToken,
} from "@/lib/auth";

export async function GET() {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  const authenticated = await verifySessionToken("admin", token);
  return NextResponse.json({ authenticated });
}

export async function POST(request: Request) {
  if (!isAuthConfigured("admin")) {
    return NextResponse.json(
      {
        authenticated: false,
        error: "Configuración de acceso incompleta en el servidor.",
      },
      { status: 503 },
    );
  }

  let pin = "";
  try {
    const body = (await request.json()) as { pin?: unknown };
    if (typeof body.pin === "string") {
      pin = body.pin;
    }
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Solicitud inválida." },
      { status: 400 },
    );
  }

  if (!(await verifyPin("admin", pin))) {
    return NextResponse.json(
      { authenticated: false, error: "Código de administración incorrecto." },
      { status: 401 },
    );
  }

  const token = await createSessionToken("admin");
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, token, getSessionCookieOptions());
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", getSessionCookieOptions(0));
  return response;
}
