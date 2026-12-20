const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createApi(fetch, window = {}) {
  const context = { window, fetch, Headers, FormData, URLSearchParams };
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/api.js"), "utf8"), context);
  return context.window.ErpApi;
}

test("CSRF rate-limit errors show the retry time and allow another attempt", async () => {
  let calls = 0;
  const api = createApi(async () => {
    calls += 1;
    if (calls === 1) return { status: 429, headers: new Headers({ "retry-after": "29" }) };
    if (calls === 2) return { ok: true, status: 200, json: async () => ({ token: "test-token" }) };
    return { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ success: true }) };
  });
  await assert.rejects(api.post("/api/example", {}), /Previše zahtjeva.*29 sekundi/);
  assert.equal((await api.post("/api/example", {})).success, true);
  assert.equal(calls, 3);
});

test("missing CSRF tokens are reported before sending a write request", async () => {
  let calls = 0;
  const api = createApi(async () => {
    calls += 1;
    return { ok: true, status: 200, json: async () => ({}) };
  });
  await assert.rejects(api.post("/api/example", {}), /nije vratio valjan CSRF token/);
  assert.equal(calls, 1);
});

test("other CSRF failures include their HTTP status", async () => {
  const api = createApi(async () => ({ ok: false, status: 503 }));
  await assert.rejects(api.post("/api/example", {}), /HTTP 503/);
});

test("invalid credentials show the server error without redirecting", async () => {
  const window = { location: { href: "/login" } };
  const api = createApi(async (url) => url === "/api/csrf-token"
    ? { ok: true, status: 200, json: async () => ({ token: "test-token" }) }
    : { ok: false, status: 401, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ message: "Neispravna e-mail adresa ili lozinka." }) }, window);
  await assert.rejects(api.post("/api/auth/login", {}), /Neispravna e-mail adresa ili lozinka/);
  assert.equal(window.location.href, "/login");
});

test("unauthorized protected requests still redirect to login", async () => {
  const window = { location: { href: "/ponude" } };
  const api = createApi(async () => ({ status: 401 }), window);
  await assert.rejects(api.get("/api/offers"), /Potrebna je prijava/);
  assert.equal(window.location.href, "/");
});
