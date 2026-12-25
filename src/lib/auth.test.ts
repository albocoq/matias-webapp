import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  createSessionToken,
  isAuthConfigured,
  getSessionCookieOptions,
  sanitizeNextPath,
  SESSION_MAX_AGE_SECONDS,
  verifyPin,
  verifySessionToken,
} from "./auth.ts";

const ORIGINAL_ENV = {
  STAFF_ACCESS_PIN: process.env.STAFF_ACCESS_PIN,
  ADMIN_ACCESS_PIN: process.env.ADMIN_ACCESS_PIN,
  AUTH_COOKIE_SECRET: process.env.AUTH_COOKIE_SECRET,
};

function restoreEnv() {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe("auth helpers", () => {
  beforeEach(() => {
    process.env.STAFF_ACCESS_PIN = "4821";
    process.env.ADMIN_ACCESS_PIN = "9753";
    process.env.AUTH_COOKIE_SECRET = "test-secret-key-for-hmac-signing";
  });

  afterEach(() => {
    restoreEnv();
  });

  it("validates staff and admin PINs independently", async () => {
    assert.equal(await verifyPin("staff", "4821"), true);
    assert.equal(await verifyPin("staff", " 4821 "), true);
    assert.equal(await verifyPin("staff", "9753"), false);
    assert.equal(await verifyPin("staff", "482"), false);
    assert.equal(await verifyPin("staff", ""), false);

    assert.equal(await verifyPin("admin", "9753"), true);
    assert.equal(await verifyPin("admin", "4821"), false);
  });

  it("fails closed when env vars are missing", async () => {
    delete process.env.STAFF_ACCESS_PIN;
    assert.equal(isAuthConfigured("staff"), false);
    assert.equal(isAuthConfigured("admin"), true);
    assert.equal(await verifyPin("staff", "4821"), false);

    delete process.env.AUTH_COOKIE_SECRET;
    assert.equal(isAuthConfigured("admin"), false);
    assert.equal(await verifyPin("admin", "9753"), false);
  });

  it("signs and verifies role-scoped tokens with expiry", async () => {
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    const staffToken = await createSessionToken("staff", now);
    const adminToken = await createSessionToken("admin", now);

    assert.equal(await verifySessionToken("staff", staffToken, now), true);
    assert.equal(await verifySessionToken("admin", staffToken, now), false);
    assert.equal(await verifySessionToken("admin", adminToken, now), true);
    assert.equal(await verifySessionToken("staff", adminToken, now), false);
    assert.equal(await verifySessionToken("admin", adminToken, now + 30 * 60 * 1000), false);
    assert.equal(await verifySessionToken("admin", adminToken, now + 29 * 60 * 1000), true);

    const afterExpiry = now + (SESSION_MAX_AGE_SECONDS + 1) * 1000;
    assert.equal(
      await verifySessionToken("staff", staffToken, afterExpiry),
      false,
    );

    const tampered = `${staffToken}x`;
    assert.equal(await verifySessionToken("staff", tampered, now), false);
    assert.equal(await verifySessionToken("staff", undefined, now), false);
    assert.equal(await verifySessionToken("staff", "bad.token", now), false);
  });

  it("keeps the tablet session across browser restarts until expiry", async () => {
    const now = Date.UTC(2026, 0, 1, 12);
    const token = await createSessionToken("staff", now);
    const cookie = getSessionCookieOptions();
    assert.equal(cookie.maxAge, 180 * 24 * 60 * 60);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.path, "/");
    assert.equal(await verifySessionToken("staff", token, now + 86400000), true);
    assert.equal(await verifySessionToken("staff", token, now + cookie.maxAge * 1000), false);
    assert.equal(getSessionCookieOptions(0).maxAge, 0);
  });

  it("rejects equal PINs and weak production configuration", () => {
    const nodeEnv = process.env.NODE_ENV;
    try {
      process.env.ADMIN_ACCESS_PIN = process.env.STAFF_ACCESS_PIN;
      assert.equal(isAuthConfigured("admin"), false);
      Object.assign(process.env, { NODE_ENV: "production", STAFF_ACCESS_PIN: "123456", ADMIN_ACCESS_PIN: "87654321" });
      assert.equal(isAuthConfigured("staff"), false);
      process.env.AUTH_COOKIE_SECRET = "0123456789abcdef".repeat(4);
      assert.equal(isAuthConfigured("staff"), true);
      process.env.ADMIN_ACCESS_PIN = "123456";
      assert.equal(isAuthConfigured("staff"), false);
    } finally {
      if (nodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
      else Object.assign(process.env, { NODE_ENV: nodeEnv });
    }
  });

  it("rejects unsafe redirect paths", () => {
    assert.equal(sanitizeNextPath("/checklist/apertura"), "/checklist/apertura");
    assert.equal(sanitizeNextPath("/admin"), "/admin");
    assert.equal(sanitizeNextPath("//evil.example"), "/");
    assert.equal(sanitizeNextPath("/\\evil.example"), "/");
    assert.equal(sanitizeNextPath("https://evil.example"), "/");
    assert.equal(sanitizeNextPath("/\t/evil.example"), "/");
    assert.equal(sanitizeNextPath("/a/..//evil.example"), "/");
    assert.equal(sanitizeNextPath(undefined), "/");
  });
});
