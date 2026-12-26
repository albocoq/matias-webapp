// Run after a production build. Uses disposable Docker services and fixture credentials only.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer as createHttpsServer } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isHomeSummary } from "../../src/lib/repositories/ops-validation.ts";
import { actionRole } from "../../src/lib/repositories/ops-actions.ts";
import { getCafeDateKey } from "../../src/lib/shift-reset.ts";

const name = `silvestre-http-${randomUUID().slice(0, 8)}`;
const db = `${name}-db`, rest = `${name}-rest`;
const work = mkdtempSync(join(tmpdir(), name));
const secret = "0123456789abcdef".repeat(4);
const fixtureKey = "fixture-server-key";
const calls = [];
let gateway, app;
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const sql = (input) => execFileSync("docker", ["exec", "-i", db, "psql", "-X", "-U", "postgres", "-d", "silvestre_test", "-v", "ON_ERROR_STOP=1"], { input, stdio: ["pipe", "inherit", "inherit"] });
const migrate = file => sql(readFileSync(join("supabase/migrations", file)));
async function ready(check) {
  for (let i = 0; i < 80; i++) {
    try { if (await check()) return; } catch { /* still starting */ }
    await delay(250);
  }
  throw new Error("Local service did not become ready");
}
async function listen(server) {
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  return server.address().port;
}
function jwt(role) {
  const parts = [ { alg: "HS256", typ: "JWT" }, { role } ].map(value => Buffer.from(JSON.stringify(value)).toString("base64url"));
  return `${parts.join(".")}.${createHmac("sha256", secret).update(parts.join(".")).digest("base64url")}`;
}

try {
  docker("network", "create", name);
  docker("run", "--rm", "-d", "--name", db, "--network", name, "-e", "POSTGRES_PASSWORD=fixture", "-e", "POSTGRES_DB=silvestre_test", "postgres:15");
  await ready(() => docker("exec", "-e", "PGPASSWORD=fixture", db, "psql", "-h", "127.0.0.1", "-U", "postgres", "-d", "silvestre_test", "-Atqc", "select 1") === "1");
  sql("create role anon; create role authenticated; create role service_role bypassrls; create role authenticator login password 'fixture' noinherit; grant anon, authenticated, service_role to authenticator;");
  const migrations = readdirSync("supabase/migrations").filter(file => file.endsWith(".sql")).sort();
  const homeIndex = migrations.indexOf("20261226000300_home_summary.sql");
  assert.ok(homeIndex >= 0);
  for (const file of migrations.slice(0, homeIndex)) migrate(file);
  docker("run", "--rm", "-d", "--name", rest, "--network", name, "-p", "127.0.0.1::3000",
    "-e", `PGRST_DB_URI=postgres://authenticator:fixture@${db}:5432/silvestre_test`,
    "-e", "PGRST_DB_SCHEMA=public", "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`,
    "public.ecr.aws/supabase/postgrest:v17.2-middleware");
  const restOrigin = `http://${docker("port", rest, "3000/tcp")}`;
  await ready(async () => (await fetch(restOrigin)).ok);

  const cert = join(work, "cert.pem"), key = join(work, "key.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", cert], { stdio: "ignore" });
  // Model only Supabase's API-key gateway. Every RPC response comes from real PostgREST/PostgreSQL.
  gateway = createHttpsServer({ key: readFileSync(key), cert: readFileSync(cert) }, async (request, response) => {
    try {
      assert.equal(request.headers.apikey, fixtureKey);
      assert.equal(request.method, "POST");
      assert.match(request.url, /^\/rest\/v1\/rpc\/silvestre_\w+$/);
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString();
      const call = { path: request.url, body: JSON.parse(body) };
      calls.push(call);
      const upstream = await fetch(restOrigin + request.url.replace("/rest/v1", ""), {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt("service_role")}` }, body,
      });
      const result = await upstream.text();
      call.status = upstream.status;
      call.result = JSON.parse(result);
      response.writeHead(upstream.status, { "Content-Type": "application/json" }).end(result);
    } catch (error) {
      console.error(error);
      response.writeHead(500).end();
    }
  });
  const gatewayPort = await listen(gateway);
  const reservation = createServer();
  const appPort = await listen(reservation);
  await new Promise(resolve => reservation.close(resolve));
  const origin = "https://silvestre.test";
  const appUrl = `http://127.0.0.1:${appPort}`;
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
    env: { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_DATA_PROVIDER: "supabase", SUPABASE_URL: `https://127.0.0.1:${gatewayPort}`, SUPABASE_SECRET_KEY: fixtureKey,
      APP_ORIGIN: origin, AUTH_COOKIE_SECRET: secret, STAFF_ACCESS_PIN: "123456", ADMIN_ACCESS_PIN: "12345678", TRUSTED_CLIENT_IP_HEADER: "x-fixture-ip", NODE_EXTRA_CA_CERTS: cert },
    stdio: "inherit",
  });
  await ready(async () => (await fetch(`${appUrl}/robots.txt`)).ok);
  const post = (path, body, cookie) => fetch(appUrl + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "x-fixture-ip": "127.0.0.1", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  async function login(role, pin) {
    const response = await post(`/api/auth/${role}`, { pin });
    assert.equal(response.status, 200, await response.clone().text());
    return response.headers.get("set-cookie").split(";")[0];
  }
  const staff = await login("staff", "123456");
  const admin = await login("admin", "12345678");
  const home = { action: "getHomeSummary", payload: {} };
  async function operation(path, body, cookie, status, rpcCount) {
    const before = calls.length;
    const response = await post(path, body, cookie);
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    assert.equal(calls.length - before, rpcCount);
    return result;
  }

  // Reproduce the deployed schema mismatch before installing the pending migration.
  assert.deepEqual(await operation("/api/ops", home, staff, 400, 1), { error: "Operación no permitida." });
  assert.equal(calls.at(-1).result.code, "PT400");
  console.log("PASS: prior dispatcher reproduces production HTTP 400 from PostgreSQL");

  for (const file of migrations.slice(homeIndex)) migrate(file);
  for (let refresh = 0; refresh < 3; refresh++) {
    const result = await operation("/api/ops", home, staff, 200, 1);
    assert.ok(isHomeSummary(result.data));
    assert.equal(calls.at(-1).path, "/rest/v1/rpc/silvestre_staff");
    assert.deepEqual(calls.at(-1).body, { ...home, service_day: getCafeDateKey() });
    assert.deepEqual(result.data, calls.at(-1).result);
  }
  await operation("/api/ops", home, undefined, 401, 0);
  await operation("/api/ops", home, admin, 401, 0);
  await operation("/api/ops", home, "silvestre_staff=invalid", 401, 0);
  await operation("/api/ops", { ...home, payload: { dateKey: "2099-12-24" } }, staff, 400, 0);
  for (const [action, role] of Object.entries(actionRole)) {
    if (role !== "admin") continue;
    await operation("/api/ops", { action, payload: {} }, staff, 400, 0);
    await operation("/api/admin/ops", { action, payload: {} }, staff, 401, 0);
  }
  await operation("/api/ops", { action: "unknown", payload: {} }, staff, 400, 0);
  await operation("/api/admin/ops", home, admin, 400, 0);
  await operation("/api/admin/ops", { action: "getSnapshot", payload: {} }, admin, 200, 1);
  for (const action of ["listStaffNames", "listChecklistItems", "listRecipes", "getCalibrationSpec", "getChecklistView", "getChecklistRun"]) {
    const payload = action.startsWith("getChecklist") ? { shift: "apertura" } : {};
    await operation("/api/ops", { action, payload }, staff, 200, 1);
  }
  const recipes = await operation("/api/ops", { action: "listRecipes", payload: {} }, staff, 200, 1);
  assert.ok(recipes.data.length > 0);
  const recipe = await operation("/api/ops", { action: "getRecipeBySlug", payload: { slug: recipes.data[0].slug } }, staff, 200, 1);
  assert.deepEqual(recipe.data, recipes.data[0]);
  const { data: view } = await operation("/api/ops", { action: "getChecklistView", payload: { shift: "apertura" } }, staff, 200, 1);
  const task = view.items.find(item => item.station === "barra");
  assert.ok(task);
  view.run.stations.barra.checkedItemIds = [task.id];
  view.run.stations.barra.responsibleName = view.staffNames[0];
  await operation("/api/ops", { action: "saveChecklistRun", payload: { run: view.run, station: "barra", dateKey: view.run.dateKey } }, staff, 200, 1);
  const updated = await operation("/api/ops", home, staff, 200, 1);
  assert.ok(isHomeSummary(updated.data));
  assert.equal(updated.data.apertura.stations.barra.done, 1);
  console.log("PASS: Home HTTP authorization, payload, response and one RPC per refresh; existing operations");
  for (const file of readdirSync("supabase/tests").filter(file => file.endsWith(".sql")).sort()) {
    console.log(`Running ${file}`);
    sql(readFileSync(join("supabase/tests", file)));
  }
  // Run the existing concurrent creation test inside the disposable database container.
  docker("cp", "supabase/tests/concurrent_creation.sh", `${db}:/tmp/concurrent_creation.sh`);
  console.log(docker("exec", "-e", "PGHOST=/var/run/postgresql", "-e", "PGDATABASE=silvestre_test", "-e", "PGUSER=postgres", db, "bash", "/tmp/concurrent_creation.sh"));
} finally {
  if (app) app.kill();
  if (gateway) {
    gateway.closeAllConnections();
    gateway.close();
  }
  for (const container of [rest, db]) {
    try { docker("rm", "-f", container); } catch { /* may not have started */ }
  }
  try { docker("network", "rm", name); } catch { /* may not have started */ }
  rmSync(work, { recursive: true, force: true });
}
