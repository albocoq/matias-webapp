import { LoginClient } from "@/components/auth/LoginClient";
import { sanitizeNextPath } from "@/lib/auth";

interface LoginPageProps {
  searchParams: Promise<{
    mode?: string | string[];
    next?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;

  const mode = rawMode === "admin" ? "admin" : "staff";
  const defaultNext = mode === "admin" ? "/admin" : "/";
  const nextPath = sanitizeNextPath(rawNext, defaultNext);

  return <LoginClient mode={mode} nextPath={nextPath} />;
}
