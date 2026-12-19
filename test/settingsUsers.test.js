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
  assert.match(html, /\/api\/settings\/users\/\$\{form\.elements\.id\.value\}/);
});
