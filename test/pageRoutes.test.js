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

test("application displays monetary table values with euro formatting", () => {
  const api = fs.readFileSync(require.resolve("../public/js/api.js"), "utf8");
  const generic = fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8");
  const offers = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");

  assert.match(api, /formatErpCurrency/);
  assert.match(api, /currency: "EUR"/);
  assert.match(generic, /currencyFields/);
  assert.match(offers, /window\.formatErpCurrency/);
  assert.match(invoices, /window\.formatErpCurrency/);
});

test("invoice table follows offer-style column order", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/invoices.html"), "utf8");
  const script = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");

  assert.ok(html.indexOf("<th>Broj</th>") < html.indexOf("<th>Klijent</th>"));
  assert.ok(html.indexOf("<th>Klijent</th>") < html.indexOf("<th>Status dokumenta</th>"));
  assert.match(script, /\{ name: "number" \}[\s\S]*\{ name: "client"[\s\S]*\{ name: "status"/);
});

test("invoice search and new button follow offer header layout", () => {
  const offers = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");
  const invoices = fs.readFileSync(require.resolve("../public/pages/invoices.html"), "utf8");

  assert.match(invoices, /<div class="d-flex gap-2 mb-3">[\s\S]*<input id="search" class="form-control"[\s\S]*<button id="new-button" class="btn btn-primary text-nowrap"/);
  assert.match(offers, /<div class="d-flex gap-2 mb-3">/);
  assert.doesNotMatch(invoices, /flex-wrap|flex-grow-1/);
});

test("selected catalogue and inventory tables expose sortable columns", () => {
  const generic = fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8");
  const services = fs.readFileSync(require.resolve("../public/pages/services.html"), "utf8");
  const equipment = fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8");
  const clients = fs.readFileSync(require.resolve("../public/js/clients.js"), "utf8");
  const suppliers = fs.readFileSync(require.resolve("../public/pages/suppliers.html"), "utf8");
  const materials = fs.readFileSync(require.resolve("../public/pages/materials.html"), "utf8");
  const offers = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const expenses = fs.readFileSync(require.resolve("../public/pages/expenses.html"), "utf8");
  const css = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");

  assert.match(generic, /function setupSortableHeaders/);
  assert.match(generic, /sortItems/);
  assert.match(generic, /crud-sort-indicator/);
  assert.match(generic, /__selected/);
  assert.match(generic, /Poredaj po odabiru/);
  assert.match(services, /sortable: true/);
  assert.match(equipment, /sortable: true/);
  assert.match(clients, /sortable: true/);
  assert.match(suppliers, /sortable:true/);
  assert.match(materials, /sortable: true/);
  assert.match(offers, /sortable: true/);
  assert.match(invoices, /sortable: true/);
  assert.match(expenses, /sortable: true/);
  assert.match(css, /\.crud-sortable/);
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
