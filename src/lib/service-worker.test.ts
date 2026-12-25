import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("service worker removes legacy caches and only intercepts navigation", async () => {
  const events = new Map<string, (event: any) => void>();
  const deleted: string[] = [];
  let installed = "";
  const offline = new Response("offline");
  runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), {
    URL, Request: class { readonly path: string; constructor(path: string) { this.path = path; } }, Response,
    fetch: async () => { throw new Error("offline"); },
    caches: {
      open: async () => ({ add: async (req: { path: string }) => { installed = req.path; } }),
      keys: async () => ["silvestre-ops-shell-v4", "silvestre-ops-shell-v5", "other-app"],
      delete: async (name: string) => { deleted.push(name); },
      match: async () => offline,
    },
    self: {
      location: { origin: "https://fixture.invalid" },
      addEventListener: (name: string, fn: (event: any) => void) => events.set(name, fn),
      skipWaiting: async () => {}, clients: { claim: async () => {} },
    },
  });
  let pending: Promise<unknown> | undefined;
  events.get("install")!({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
  await pending; assert.equal(installed, "/offline.html");
  events.get("activate")!({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
  await pending; assert.deepEqual(deleted, ["silvestre-ops-shell-v4"]);
  for (const path of ["/_next/static/chunk.js", "/images/picture.jpg", "/api/ops"]) {
    events.get("fetch")!({ request: { url: "https://fixture.invalid" + path, method: "GET", mode: "cors" },
      respondWith: () => assert.fail("non-navigation must use normal HTTP fetching") });
  }
  events.get("fetch")!({ request: { url: "https://fixture.invalid/", method: "GET", mode: "navigate" },
    respondWith: (promise: Promise<unknown>) => { pending = promise; } });
  assert.equal(await pending, offline);
});
