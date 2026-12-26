// Shared by Next's build config and server-side request/authentication checks.
export type ConfigIssue = {
  variable: "NEXT_PUBLIC_DATA_PROVIDER" | "SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_URL" |
    "SUPABASE_SECRET_KEY" | "STAFF_ACCESS_PIN" | "ADMIN_ACCESS_PIN" |
    "AUTH_COOKIE_SECRET" | "APP_ORIGIN" | "TRUSTED_CLIENT_IP_HEADER";
  code: "MISSING" | "INVALID_VALUE" | "INVALID_LENGTH" | "INVALID_FORMAT" |
    "INVALID_URL" | "HTTPS_REQUIRED" | "EMBEDDED_CREDENTIALS" | "INVALID_ORIGIN" |
    "INSUFFICIENT_DIVERSITY" | "IDENTICAL_PINS";
  reason: string;
};

export function providerIssues(): ConfigIssue[] {
  const provider = process.env.NEXT_PUBLIC_DATA_PROVIDER;
  return provider === "supabase" ? [] : [{
    variable: "NEXT_PUBLIC_DATA_PROVIDER", code: provider ? "INVALID_VALUE" : "MISSING",
    reason: "Must be exactly supabase",
  }];
}

export function supabaseUrl(): string | undefined {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function supabaseIssues(production: boolean): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const value = supabaseUrl();
  const variable = process.env.SUPABASE_URL ? "SUPABASE_URL" : "NEXT_PUBLIC_SUPABASE_URL";
  if (!value) {
    issues.push({ variable: "SUPABASE_URL", code: "MISSING", reason: "Set SUPABASE_URL or its fallback NEXT_PUBLIC_SUPABASE_URL" });
    issues.push({ variable: "NEXT_PUBLIC_SUPABASE_URL", code: "MISSING", reason: "Required when SUPABASE_URL is unset or empty" });
  } else if (production) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") issues.push({ variable, code: "HTTPS_REQUIRED", reason: "Must use HTTPS" });
      if (url.username || url.password) issues.push({ variable, code: "EMBEDDED_CREDENTIALS", reason: "Must not contain a username or password" });
    } catch {
      issues.push({ variable, code: "INVALID_URL", reason: "Must be a valid HTTPS URL. SUPABASE_URL takes precedence when non-empty" });
    }
  }
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!(production ? secret?.trim() : secret)) {
    issues.push({ variable: "SUPABASE_SECRET_KEY", code: secret ? "INVALID_FORMAT" : "MISSING", reason: "Must contain a non-blank server API key" });
  }
  return issues;
}

export function pinIssues(role: "staff" | "admin", production: boolean): ConfigIssue[] {
  const variable = role === "admin" ? "ADMIN_ACCESS_PIN" : "STAFF_ACCESS_PIN";
  const value = role === "admin" ? process.env.ADMIN_ACCESS_PIN : process.env.STAFF_ACCESS_PIN;
  const other = role === "admin" ? process.env.STAFF_ACCESS_PIN : process.env.ADMIN_ACCESS_PIN;
  const minimum = production ? (role === "admin" ? 8 : 6) : 4;
  const issues: ConfigIssue[] = [];
  if (!value) return [{ variable, code: "MISSING", reason: `Must contain ${minimum} to 12 digits` }];
  if (value.length < minimum || value.length > 12) issues.push({ variable, code: "INVALID_LENGTH", reason: `Must contain ${minimum} to 12 digits` });
  if (!/^[0-9]+$/.test(value)) issues.push({ variable, code: "INVALID_FORMAT", reason: "Must contain only ASCII digits" });
  if (value === other) issues.push({ variable, code: "IDENTICAL_PINS", reason: "Staff and administrator PINs must differ" });
  return issues;
}

export function cookieSecretIssues(production: boolean): ConfigIssue[] {
  const variable = "AUTH_COOKIE_SECRET";
  const secret = process.env.AUTH_COOKIE_SECRET;
  if (!secret) return [{ variable, code: "MISSING", reason: production ? "Set a 64-character hexadecimal signing secret with at least 8 distinct characters" : "Set a session signing secret" }];
  if (!production) return [];
  const issues: ConfigIssue[] = [];
  if (secret.length !== 64) issues.push({ variable, code: "INVALID_LENGTH", reason: "Must contain exactly 64 hexadecimal characters" });
  if (!/^[a-fA-F0-9]+$/.test(secret)) issues.push({ variable, code: "INVALID_FORMAT", reason: "Must contain only hexadecimal characters" });
  if (new Set(secret.toLowerCase()).size < 8) issues.push({ variable, code: "INSUFFICIENT_DIVERSITY", reason: "Must contain at least 8 distinct hexadecimal characters (case-insensitive)" });
  return issues;
}

export function authConfigurationIssues(production: boolean, role: "staff" | "admin" = "staff"): ConfigIssue[] {
  return [
    ...(production ? [...pinIssues("staff", true), ...pinIssues("admin", true)] : pinIssues(role, false)),
    ...cookieSecretIssues(production),
  ];
}

export function originConfiguration(production: boolean, requestUrl?: string): { origin: string | null; issues: ConfigIssue[] } {
  const variable = "APP_ORIGIN";
  const configured = process.env.APP_ORIGIN;
  if (!configured && production) return { origin: null, issues: [{ variable, code: "MISSING", reason: "Set the public HTTPS application origin" }] };
  try {
    const url = new URL(configured || requestUrl || "");
    const issues: ConfigIssue[] = [];
    if (url.protocol !== "https:" && (production || url.protocol !== "http:")) {
      issues.push({ variable, code: "HTTPS_REQUIRED", reason: production ? "Must use HTTPS" : "Must use HTTP or HTTPS" });
    }
    if (configured && (url.pathname !== "/" || url.search || url.hash || url.username || url.password)) {
      issues.push({ variable, code: "INVALID_ORIGIN", reason: "Must be an origin with no non-root path, query, fragment or embedded credentials" });
    }
    return { origin: issues.length ? null : url.origin, issues };
  } catch {
    return { origin: null, issues: [{ variable, code: "INVALID_URL", reason: "Must be a valid application origin" }] };
  }
}

export function sourceHeaderIssues(): ConfigIssue[] {
  const name = process.env.TRUSTED_CLIENT_IP_HEADER;
  return name && /^[a-z0-9-]+$/i.test(name) ? [] : [{
    variable: "TRUSTED_CLIENT_IP_HEADER", code: name ? "INVALID_FORMAT" : "MISSING",
    reason: "Set a trusted single-IP header name using only letters, digits and hyphens",
  }];
}

export function productionConfigurationIssues(): ConfigIssue[] {
  return [
    ...providerIssues(), ...supabaseIssues(true), ...authConfigurationIssues(true),
    ...originConfiguration(true).issues, ...sourceHeaderIssues(),
  ];
}

export function buildConfigurationIssues(): ConfigIssue[] {
  // Project variables are available in both phases of a standard Vercel production build.
  // Other builds may receive server credentials only when the built application starts.
  return process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production"
    ? productionConfigurationIssues() : providerIssues();
}
