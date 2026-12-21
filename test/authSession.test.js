const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { requireAuth } = require("../middleware/auth");

function response() {
  return {
    status(code) { this.statusCode = code; return this; },
    clearCookie(name) { this.clearedCookie = name; },
    json(body) { this.body = body; return this; },
  };
}

test("invalid session is destroyed before returning unauthorized", async () => {
  let destroyed = false;
  const req = { session: {
    user: { id: "1", role: "administrator" },
    authToken: "invalid-token",
    destroy(callback) { destroyed = true; callback(); },
  } };
  const res = response();
  await requireAuth(req, res, (error) => { throw error || new Error("Unexpected next"); });
  assert.equal(destroyed, true);
  assert.equal(res.clearedCookie, "elektro.sid");
  assert.equal(res.statusCode, 401);
  assert.match(res.body.message, /Sesija je istekla/);
});

test("session destruction errors reach error handling", async () => {
  const failure = new Error("Session store unavailable");
  const req = { session: { user: { id: "1" }, destroy(callback) { callback(failure); } } };
  const res = response();
  let received;
  await requireAuth(req, res, (error) => { received = error; });
  assert.equal(received, failure);
  assert.equal(res.statusCode, undefined);
});

test("administrator bootstrap is hidden when an administrator exists", () => {
  const html = fs.readFileSync(require.resolve("../public/index.html"), "utf8");
  const auth = fs.readFileSync(require.resolve("../public/js/auth.js"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/authRoutes.js"), "utf8");

  assert.match(html, /id="bootstrap-details"[\s\S]*hidden/);
  assert.match(auth, /bootstrap-status/);
  assert.match(auth, /bootstrapDetails\.hidden = Boolean\(data\.hasAdministrator\)/);
  assert.match(route, /router\.get\("\/bootstrap-status"/);
  assert.match(route, /role: "administrator", active: true/);
});
