import type { ConfigIssue } from "./config-validation.ts";

type DiagnosticSource = "proxy" | "ops-api" | "pin-login" | "auth-staff" | "auth-admin" | "auth-logout" | "build";
type DiagnosticIssue = ConfigIssue | {
  variable: "TRUSTED_CLIENT_IP_HEADER";
  code: "MISSING_OR_INVALID_IP";
  reason: string;
};

const LOG_INTERVAL_MS = 60_000;
const lastLogged = new Map<string, { signature: string; time: number }>();

function logDiagnostic(source: DiagnosticSource, event: string, code: string, issues: readonly DiagnosticIssue[]) {
  const sanitizedIssues = issues.map(({ variable, code, reason }) => ({ variable, code, reason }));
  const signature = JSON.stringify(sanitizedIssues);
  const key = `${source}:${code}`;
  const now = Date.now();
  const last = lastLogged.get(key);
  if (last?.signature === signature && now - last.time < LOG_INTERVAL_MS) return;
  lastLogged.set(key, { signature, time: now });
  console.error(JSON.stringify({ event, code, source, issues: sanitizedIssues }));
}

export function logConfigurationIssues(source: DiagnosticSource, issues: readonly ConfigIssue[]) {
  logDiagnostic(source, "production_configuration_invalid", "CONFIG_INVALID", issues);
}

export function configurationError(source: DiagnosticSource, issues: readonly ConfigIssue[]) {
  logConfigurationIssues(source, issues);
  return { error: "Configuración de producción incompleta.", code: "CONFIG_INVALID" };
}

export function trustedIngressError() {
  logDiagnostic("pin-login", "trusted_ingress_invalid", "TRUSTED_INGRESS_INVALID", [{
    variable: "TRUSTED_CLIENT_IP_HEADER", code: "MISSING_OR_INVALID_IP",
    reason: "The configured trusted header must supply a single valid IP address",
  }]);
  return { error: "No se pudo verificar el origen de la solicitud.", code: "TRUSTED_INGRESS_INVALID" };
}
