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

test("supplier form includes banking and business details", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/suppliers.html"), "utf8");
  const model = fs.readFileSync(require.resolve("../models/Supplier.js"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/supplierRoutes.js"), "utf8");

  for (const field of ["iban", "bank", "swift", "postalCode", "city", "country", "mobile", "website", "paymentTerms", "deliveryTerms", "category", "taxStatus"]) {
    assert.match(html, new RegExp(`name:"${field}"`));
  }
  assert.match(model, /iban:/);
  assert.match(model, /swift:/);
  assert.match(route, /normalizeSupplier/);
  assert.match(route, /IBAN dobavljača nije valjan/);
  assert.match(route, /SWIFT\/BIC dobavljača nije valjan/);
});
test("sidebar supports direct drag reordering without header actions", () => {
  const sidebar = fs.readFileSync(require.resolve("../public/components/sidebar.html"), "utf8");
  const main = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");

  assert.doesNotMatch(sidebar, /sidebar-head-actions|sidebar-reorder-button|sidebar-reorder-reset/);
  assert.match(main, /erp:sidebar-order/);
  assert.match(main, /dragstart/);
  assert.match(main, /ArrowUp/);
  assert.match(main, /ArrowDown/);
  assert.match(css, /\.sidebar-nav a\[data-page\]/);
});
