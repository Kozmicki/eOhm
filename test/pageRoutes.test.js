const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("removed modules are absent while dashboard and suppliers remain", () => {
  const source = fs.readFileSync(require.resolve("../routes/pageRoutes.js"), "utf8");
  const sidebar = fs.readFileSync(require.resolve("../public/components/sidebar.html"), "utf8");
  const server = fs.readFileSync(require.resolve("../server.js"), "utf8");

  assert.doesNotMatch(source, /radni-nalozi|projekti/);
  assert.doesNotMatch(sidebar, /Radni nalozi|Projekti/);
  assert.match(sidebar, /Dobavljači|Nadzorna ploča/);
  assert.doesNotMatch(server, /workOrderRoutes|projectRoutes/);
  assert.match(server, /dashboardRoutes|supplierRoutes/);
});

test("kept modules remain in page routes", () => {
  const source = fs.readFileSync(require.resolve("../routes/pageRoutes.js"), "utf8");
  for (const route of ["/nadzorna-ploca", "/klijenti", "/ponude", "/cjenik-usluga", "/racuni", "/materijal-i-skladiste", "/dobavljaci", "/troskovi", "/alat-i-oprema", "/dokumentacija", "/izvjestaji", "/kalkulator-isplativosti", "/knjigovodstvo", "/postavke", "/pomoc"]) {
    assert.match(source, new RegExp(route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});
