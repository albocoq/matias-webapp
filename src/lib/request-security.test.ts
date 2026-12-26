import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationOrigin, jsonRequestStatus, productionConfigurationReady, trustedRequestSource } from "./request-security.ts";

test("production uses the configured origin and rejects spoofed origins or forwarding headers", () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, {
      NODE_ENV: "production", APP_ORIGIN: "https://cafe.example",
      TRUSTED_CLIENT_IP_HEADER: "x-verified-client-ip", NEXT_PUBLIC_DATA_PROVIDER: "supabase",
      SUPABASE_URL: "https://database.example", SUPABASE_SECRET_KEY: "fixture",
      STAFF_ACCESS_PIN: "123456", ADMIN_ACCESS_PIN: "87654321", AUTH_COOKIE_SECRET: "0123456789abcdef".repeat(4),
    });
    const request = (origin: string, extra: Record<string,string> = {}) => new Request("http://localhost:3000/api/ops", {
      method: "POST", headers: { origin, "content-type": "application/json", ...extra },
    });
    assert.equal(applicationOrigin("http://localhost:3000"), "https://cafe.example");
    assert.equal(jsonRequestStatus(request("https://cafe.example")), null);
    assert.equal(jsonRequestStatus(request("https://evil.example", {"x-forwarded-host":"evil.example"})), 403);
    assert.equal(jsonRequestStatus(request("https://cafe.example", {"content-type":"text/plain"})), 415);
    assert.equal(jsonRequestStatus(request("https://cafe.example", {"sec-fetch-site":"cross-site"})), 403);
    assert.equal(trustedRequestSource(request("https://cafe.example", {"x-forwarded-for":"192.0.2.1"})), null);
    assert.equal(trustedRequestSource(request("https://cafe.example", {"x-verified-client-ip":"192.0.2.1, 192.0.2.2"})), null);
    assert.equal(trustedRequestSource(request("https://cafe.example", {"x-verified-client-ip":"2001:db8:1:2::1"})), "2001:db8:1:2::/64");
    assert.equal(trustedRequestSource(request("https://cafe.example", {"x-verified-client-ip":"2001:db8:1:2::2"})), "2001:db8:1:2::/64");
    assert.equal(productionConfigurationReady(), true);
    process.env.NEXT_PUBLIC_DATA_PROVIDER = "local";
    assert.equal(productionConfigurationReady(), false);
    delete process.env.APP_ORIGIN;
    assert.equal(jsonRequestStatus(request("https://cafe.example")), 503);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
