import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  sanitizeNextPath,
  STAFF_SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { originConfiguration, productionConfigurationIssues } from "@/lib/config-validation";
import { configurationError } from "@/lib/config-diagnostics";

const PUBLIC_EXACT_PATHS = new Set([
  "/manifest.webmanifest",
  "/sw.js",
  "/offline.html",
  "/robots.txt",
  "/favicon.ico",
]);

function isPublicAssetOrAuthApi(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (pathname.startsWith("/images/")) return true;
  if (pathname.startsWith("/icons/")) return true;
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return true;
  }
  return false;
}

function isProtectedPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;

  if (isPublicAssetOrAuthApi(pathname)) {
    return NextResponse.next();
  }

  const production = process.env.NODE_ENV === "production";
  const { origin, issues: originIssues } = originConfiguration(production, request.url);
  const issues = production ? productionConfigurationIssues() : originIssues;
  if (!origin || issues.length) {
    return NextResponse.json(configurationError("proxy", issues), { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }

  const staffToken = request.cookies.get(STAFF_SESSION_COOKIE)?.value;
  const adminToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

  if (pathname === "/login") {
    const mode = searchParams.get("mode");
    if (mode === "admin") {
      if (await verifySessionToken("admin", adminToken)) {
        const target = sanitizeNextPath(searchParams.get("next"), "/admin");
        return NextResponse.redirect(new URL(target, origin));
      }
      return NextResponse.next();
    }
    if (await verifySessionToken("staff", staffToken)) {
      const target = sanitizeNextPath(searchParams.get("next"), "/");
      return NextResponse.redirect(new URL(target, origin));
    }
    return NextResponse.next();
  }

  if (isProtectedPrefix(pathname, "/api/admin")) {
    const ok = await verifySessionToken("admin", adminToken);
    if (!ok) {
      return NextResponse.json(
        { authenticated: false, error: "Acceso denegado.", code: "AUTH_REQUIRED" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return NextResponse.next();
  }

  if (isProtectedPrefix(pathname, "/api")) {
    const ok = await verifySessionToken("staff", staffToken);
    if (!ok) {
      return NextResponse.json(
        { authenticated: false, error: "Acceso denegado.", code: "AUTH_REQUIRED" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return NextResponse.next();
  }

  if (isProtectedPrefix(pathname, "/admin")) {
    const ok = await verifySessionToken("admin", adminToken);
    if (!ok) {
      const loginUrl = new URL("/login", origin);
      loginUrl.searchParams.set("mode", "admin");
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  const staffOk = await verifySessionToken("staff", staffToken);
  if (!staffOk) {
    const loginUrl = new URL("/login", origin);
    if (pathname !== "/" || search) {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|robots.txt|icons/).*)",
  ],
};
