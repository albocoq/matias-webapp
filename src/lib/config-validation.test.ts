import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { buildConfigurationIssues, productionConfigurationIssues, supabaseUrl } from "./config-validation.ts";
import { configurationError, trustedIngressError } from "./config-diagnostics.ts";
import { isAuthConfigured } from "./auth.ts";
import { productionConfigurationReady } from "./request-security.ts";

const valid = {
  NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production",
  NEXT_PUBLIC_DATA_PROVIDER: "supabase", SUPABASE_URL: "https://db.example.invalid",
  NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_SECRET_KEY: "fixture-server-key",
  STAFF_ACCESS_PIN: "314159", ADMIN_ACCESS_PIN: "27182818",
  AUTH_COOKIE_SECRET: "0123456789abcdef".repeat(4), APP_ORIGIN: "https://cafe.example.invalid",
  TRUSTED_CLIENT_IP_HEADER: "x-vercel-forwarded-for",
};
const original = { ...process.env };
beforeEach(() => Object.assign(process.env, valid));
afterEach(() => {
  for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
  Object.assign(process.env, original);
});

const issueKeys = () => productionConfigurationIssues().map(issue => `${issue.variable}:${issue.code}`);

test("accepts complete production configuration and reports all absent variables", () => {
  assert.deepEqual(productionConfigurationIssues(), []);
  assert.equal(productionConfigurationReady(), true);
  for (const key of Object.keys(valid)) {
    if (!["NODE_ENV", "VERCEL", "VERCEL_ENV"].includes(key)) delete process.env[key];
  }
  assert.deepEqual(new Set(issueKeys()), new Set(Object.keys(valid)
    .filter(key => !["NODE_ENV", "VERCEL", "VERCEL_ENV"].includes(key))
    .map(key => `${key}:MISSING`)));
  assert.equal(productionConfigurationReady(), false);
});

test("reports simultaneous malformed values and exact rules", () => {
  Object.assign(process.env, {
    NEXT_PUBLIC_DATA_PROVIDER: "Supabase", SUPABASE_URL: "http://user:password@db.example.invalid",
    SUPABASE_SECRET_KEY: "   ", STAFF_ACCESS_PIN: "abc", ADMIN_ACCESS_PIN: "1234567",
    AUTH_COOKIE_SECRET: "zzzz", APP_ORIGIN: "http://cafe.example.invalid/login?x=1",
    TRUSTED_CLIENT_IP_HEADER: "bad header",
  });
  assert.deepEqual(new Set(issueKeys()), new Set([
    "NEXT_PUBLIC_DATA_PROVIDER:INVALID_VALUE", "SUPABASE_URL:HTTPS_REQUIRED",
    "SUPABASE_URL:EMBEDDED_CREDENTIALS", "SUPABASE_SECRET_KEY:INVALID_FORMAT",
    "STAFF_ACCESS_PIN:INVALID_LENGTH", "STAFF_ACCESS_PIN:INVALID_FORMAT",
    "ADMIN_ACCESS_PIN:INVALID_LENGTH", "AUTH_COOKIE_SECRET:INVALID_LENGTH",
    "AUTH_COOKIE_SECRET:INVALID_FORMAT", "AUTH_COOKIE_SECRET:INSUFFICIENT_DIVERSITY",
    "APP_ORIGIN:HTTPS_REQUIRED", "APP_ORIGIN:INVALID_ORIGIN", "TRUSTED_CLIENT_IP_HEADER:INVALID_FORMAT",
  ]));
  assert.equal(isAuthConfigured("staff"), false);
});

test("uses public Supabase URL only when the primary is empty or absent", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fallback.example.invalid";
  assert.equal(supabaseUrl(), valid.SUPABASE_URL);
  process.env.SUPABASE_URL = "malformed";
  assert.deepEqual(issueKeys(), ["SUPABASE_URL:INVALID_URL"]);
  process.env.SUPABASE_URL = "";
  assert.equal(supabaseUrl(), process.env.NEXT_PUBLIC_SUPABASE_URL);
  assert.deepEqual(issueKeys(), []);
  delete process.env.SUPABASE_URL;
  assert.deepEqual(issueKeys(), []);
  process.env.NEXT_PUBLIC_SUPABASE_URL = "malformed";
  assert.deepEqual(issueKeys(), ["NEXT_PUBLIC_SUPABASE_URL:INVALID_URL"]);
});

test("rejects identical PINs and enforces case-insensitive secret diversity", () => {
  process.env.STAFF_ACCESS_PIN = valid.ADMIN_ACCESS_PIN;
  process.env.AUTH_COOKIE_SECRET = "aAbBcCdD".repeat(8);
  assert.deepEqual(issueKeys(), ["STAFF_ACCESS_PIN:IDENTICAL_PINS", "ADMIN_ACCESS_PIN:IDENTICAL_PINS", "AUTH_COOKIE_SECRET:INSUFFICIENT_DIVERSITY"]);
  assert.equal(isAuthConfigured("staff"), false);
  assert.equal(isAuthConfigured("admin"), false);
});

test("Vercel production build checks all settings, standalone builds allow runtime injection", () => {
  delete process.env.AUTH_COOKIE_SECRET;
  assert.deepEqual(buildConfigurationIssues(), productionConfigurationIssues());
  assert.deepEqual(issueKeys(), ["AUTH_COOKIE_SECRET:MISSING"]);
  delete process.env.VERCEL;
  assert.deepEqual(buildConfigurationIssues(), []);
  delete process.env.NEXT_PUBLIC_DATA_PROVIDER;
  assert.deepEqual(buildConfigurationIssues().map(issue => issue.variable), ["NEXT_PUBLIC_DATA_PROVIDER"]);
});

test("configuration logs are structured, redacted and deduplicated; public responses are generic", (t) => {
  const logger = t.mock.method(console, "error", () => {});
  const privateValues = {
    SUPABASE_URL: "http://private-user:private-password@private-db.example.invalid",
    STAFF_ACCESS_PIN: "sensitive-pin-fixture", ADMIN_ACCESS_PIN: "9876543210",
    AUTH_COOKIE_SECRET: "sensitive-signing-fixture", SUPABASE_SECRET_KEY: "sensitive-api-fixture",
    APP_ORIGIN: "https://private-origin.example.invalid/private-path",
    TRUSTED_CLIENT_IP_HEADER: "sensitive header fixture", NEXT_PUBLIC_DATA_PROVIDER: "sensitive-provider-fixture",
  };
  Object.assign(process.env, privateValues);
  const issues = productionConfigurationIssues();
  const response = configurationError("proxy", issues);
  configurationError("proxy", issues);
  assert.equal(logger.mock.callCount(), 1);
  const log = String(logger.mock.calls[0]?.arguments[0]);
  assert.deepEqual(JSON.parse(log), { event: "production_configuration_invalid", code: "CONFIG_INVALID", source: "proxy", issues });
  assert.deepEqual(response, { error: "Configuración de producción incompleta.", code: "CONFIG_INVALID" });
  for (const value of Object.values(privateValues)) {
    assert.equal(log.includes(value), false);
    assert.equal(JSON.stringify(response).includes(value), false);
  }
  process.env.AUTH_COOKIE_SECRET = valid.AUTH_COOKIE_SECRET;
  configurationError("proxy", productionConfigurationIssues());
  assert.equal(logger.mock.callCount(), 2);
  assert.equal(trustedIngressError().code, "TRUSTED_INGRESS_INVALID");
  assert.equal(JSON.parse(String(logger.mock.calls[2]?.arguments[0])).event, "trusted_ingress_invalid");
});
