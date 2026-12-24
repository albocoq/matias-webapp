import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getSessionCookieOptions,
  STAFF_SESSION_COOKIE,
} from "@/lib/auth";

type LogoutScope = "staff" | "admin" | "all";

export async function POST(request: Request) {
  let scope: LogoutScope = "all";
  try {
    const body = (await request.json()) as { scope?: unknown };
    if (
      body.scope === "staff" ||
      body.scope === "admin" ||
      body.scope === "all"
    ) {
      scope = body.scope;
    }
  } catch {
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
