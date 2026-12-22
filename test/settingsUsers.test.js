const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("settings page exposes user editing controls and optional password change", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/settings.html"), "utf8");

  assert.match(html, /id="edit-user-modal"/);
  assert.match(html, /id="edit-user-form"/);
  assert.match(html, /name="password"/);
  assert.match(html, /class="btn btn-sm btn-outline-primary edit-user"/);
  assert.match(html, /activate-user/);
  assert.match(html, /delete-user/);
  assert.match(html, /ErpApi\.delete/);
  assert.match(html, /\/api\/settings\/users\/\$\{form\.elements\.id\.value\}/);
});

test("settings route protects and permanently deletes user accounts", () => {
  const route = fs.readFileSync(require.resolve("../routes/settingsRoutes.js"), "utf8");

  assert.match(route, /router\.delete\("\/users\/:id"/);
  assert.match(route, /Ne možete obrisati vlastiti korisnički račun/);
  assert.match(route, /posljednji aktivni administratorski račun/);
  assert.match(route, /User\.findByIdAndDelete/);
});

test("application name is loaded from business settings", () => {
  const settingsRoute = fs.readFileSync(require.resolve("../routes/settingsRoutes.js"), "utf8");
  const main = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  const index = fs.readFileSync(require.resolve("../public/index.html"), "utf8");
  const sidebar = fs.readFileSync(require.resolve("../public/components/sidebar.html"), "utf8");
  const settingsPage = fs.readFileSync(require.resolve("../public/pages/settings.html"), "utf8");

  assert.match(settingsRoute, /router\.get\("\/app-name"/);
  assert.match(settingsRoute, /set\("Cache-Control", "no-store"\)/);
  assert.match(main, /\/api\/settings\/app-name/);
  assert.match(main, /cache: "no-store"/);
  assert.match(main, /applyErpAppName/);
  assert.match(index, /data-app-name/);
  assert.match(sidebar, /data-app-name/);
  assert.match(settingsPage, /applyErpAppName\?\.\(result\.settings\.name\)/);
});
