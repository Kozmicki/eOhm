const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs");
const pageRoutes = require("../routes/pageRoutes");

test("offers page exposes an explicit status change action", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");

  assert.match(html, /id="offer-status-modal"/);
  assert.match(html, /name: "status", label: "Status"/);
  assert.match(html, /\/status/, /status/);
});

test("offer PDF includes offer descriptions and terms", () => {
  const route = fs.readFileSync(require.resolve("../routes/pdfRoutes.js"), "utf8");
  const pdfService = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");

  assert.match(route, /offerDetails/);
  assert.match(route, /executionPeriod: item\.executionPeriod/);
  assert.match(route, /paymentTerms: item\.paymentTerms/);
  assert.match(route, /notes: item\.notes/);
  assert.match(pdfService, /Opis radova/);
  assert.match(pdfService, /Rok izvođenja/);
  assert.match(pdfService, /Uvjeti plaćanja/);
  assert.match(pdfService, /Napomene/);
});

test("line item selection searches service names and descriptions", () => {
  const lineItems = fs.readFileSync(require.resolve("../public/js/line-items.js"), "utf8");
  const sidebar = fs.readFileSync(require.resolve("../public/components/sidebar.html"), "utf8");
  const model = fs.readFileSync(require.resolve("../models/BusinessSettings.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");

  assert.match(lineItems, /className = "form-control form-control-sm service-search mb-2"/);
  assert.match(lineItems, /Pretraži usluge po nazivu ili opisu/);
  assert.match(lineItems, /item\.name, item\.description, item\.category/);
  assert.match(lineItems, /service-search-results/);
  assert.match(lineItems, /addRow\(\);\s+const nextSearch/);
  assert.match(lineItems, /normalizeSearch/);
  assert.match(lineItems, /serviceSearch\.addEventListener\("focus"/);
  assert.match(lineItems, /addRow\(\)/);
  assert.match(css, /\.service-search-results/);
  assert.match(sidebar, />\s*<span data-app-name>Elektro Pec-Pec<\/span>/);
  assert.match(model, /default: "Elektro Pec-Pec"/);
});

test("PDF business names replace eOhm variants with Electron", () => {
  const pdfService = fs.readFileSync(require.resolve("../services/pdfService.js"), "utf8");
  const settingsRoute = fs.readFileSync(require.resolve("../routes/settingsRoutes.js"), "utf8");

  assert.match(pdfService, /replace\(\/\\beohm\\s\+instalacije\\b\/gi, "Electron"\)/);
  assert.match(pdfService, /replace\(\/\\beohm\\b\/gi, "Electron"\)/);
  assert.match(settingsRoute, /\\beohm\\b/i);
});

test("services table and search include descriptions", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/services.html"), "utf8");
  const model = fs.readFileSync(require.resolve("../models/Service.js"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/serviceRoutes.js"), "utf8");

  assert.match(html, /<th>Opis<\/th>/);
  assert.match(html, /\{ name: "description" \}/);
  assert.match(html, /placeholder="Pretražite usluge i opise"/);
  assert.match(model, /name: "text", description: "text"/);
  assert.match(route, /\{ name: searchRegex \}/);
  assert.match(route, /\{ description: searchRegex \}/);
  assert.match(route, /\{ category: searchRegex \}/);
});

test("admin-only permanent delete is available in generic CRUD", () => {
  const crud = fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8");

  assert.match(crud, /const canDelete = \(\) => window\.currentUser\?\.role === "administrator"/);
  assert.match(crud, /\/permanent-delete/);
  assert.match(crud, /Trajno obrisati ovaj zapis/);
});

test("category options include category descriptions", () => {
  const lineItems = fs.readFileSync(require.resolve("../public/js/line-items.js"), "utf8");

  assert.match(lineItems, /categoryDescription/);
  assert.match(lineItems, /category-description/);
  assert.match(lineItems, /\$\{category\} — \$\{categoryDescription\(category\)\}/);
  assert.match(lineItems, /Elektro radovi u Knauf pregradama/);
  assert.match(lineItems, /Vanjski elektroradovi u Knauf fasadama/);
});

test("invoice overview summarizes totals and supports invoice search", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/invoices.html"), "utf8");
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/invoiceRoutes.js"), "utf8");
  const crud = fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");

  assert.match(html, /invoice-summary-total/);
  assert.match(html, /invoice-summary-paid/);
  assert.match(html, /invoice-summary-outstanding/);
  assert.match(invoices, /onLoaded\(items\)/);
  assert.match(route, /matchingClients/);
  assert.match(route, /paymentStatus: regex/);
  assert.match(crud, /Neplaćeni računi/);
  assert.match(invoices, /compact: true/);
  assert.match(crud, /compact-action/);
  assert.match(css, /\.compact-action/);
});

test("invoice creation loads items from selected offer", () => {
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const invoiceRoute = fs.readFileSync(require.resolve("../routes/invoiceRoutes.js"), "utf8");

  assert.match(invoices, /loadOfferItems/);
  assert.match(invoices, /invoiceLines\.setItems\(offer\.items/);
  assert.match(invoices, /invoiceLines\.setOfferLocked\(true\)/);
  assert.match(invoices, /offer\.issueDate/);
  assert.match(invoices, /offer\.validUntil/);
  assert.match(invoiceRoute, /Offer\.findById\(req\.body\.offer\)/);
  assert.match(invoiceRoute, /items = offer\.items/);
  assert.match(invoiceRoute, /offer\?\.issueDate/);
  assert.match(invoiceRoute, /offer\?\.validUntil/);
});

test("offer conversion copies items and totals to work order", () => {
  const offerRoute = fs.readFileSync(require.resolve("../routes/offerRoutes.js"), "utf8");
  const workOrderModel = fs.readFileSync(require.resolve("../models/WorkOrder.js"), "utf8");
  const pdfRoute = fs.readFileSync(require.resolve("../routes/pdfRoutes.js"), "utf8");

  assert.match(offerRoute, /items: current\.items\.map/);
  assert.match(offerRoute, /subtotal: current\.subtotal/);
  assert.match(offerRoute, /total: current\.total/);
  assert.match(workOrderModel, /items: \{ type: \[workOrderItemSchema\]/);
  assert.match(pdfRoute, /createBusinessDocument\("Radni nalog"/);
  assert.match(pdfRoute, /calculateWorkOrderDocument\(item\)/);
});

test("invoice project selection fills linked invoice data", () => {
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const invoiceRoute = fs.readFileSync(require.resolve("../routes/invoiceRoutes.js"), "utf8");

  assert.match(invoices, /loadProjectItems/);
  assert.match(invoices, /form\.elements\.client\.value = project\.client\._id/);
  assert.match(invoices, /form\.elements\.issueDate\.value = issueDate/);
  assert.match(invoices, /form\.elements\.dueDate\.value/);
  assert.match(invoices, /offersResult\.items/);
  assert.match(invoices, /workOrdersResult\.items/);
  assert.match(invoiceRoute, /project\?\.client/);
  assert.match(invoiceRoute, /project\?\.startDate/);
});

test("invoice creation loads all data from selected work order", () => {
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const invoiceRoute = fs.readFileSync(require.resolve("../routes/invoiceRoutes.js"), "utf8");

  assert.match(invoices, /loadWorkOrderItems/);
  assert.match(invoices, /form\.elements\.client\.value = workOrder\.client\._id/);
  assert.match(invoices, /form\.elements\.project\.value = workOrder\.project\._id/);
  assert.match(invoices, /invoiceLines\.setItems\(workOrder\.items/);
  assert.match(invoices, /invoiceLines\.setOfferLocked\(true\)/);
  assert.match(invoiceRoute, /WorkOrder\.findById\(req\.body\.workOrder\)/);
  assert.match(invoiceRoute, /items = workOrder\.items/);
});

test("invoice PDFs and pages omit fiscalization warnings", () => {
  const pdfRoute = fs.readFileSync(require.resolve("../routes/pdfRoutes.js"), "utf8");
  const invoices = fs.readFileSync(require.resolve("../public/pages/invoices.html"), "utf8");
  const projects = fs.readFileSync(require.resolve("../public/pages/projects.html"), "utf8");
  const main = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");

  assert.doesNotMatch(pdfRoute, /NEFISKALIZIRANI|nije fiskaliziran/i);
  assert.doesNotMatch(invoices, /NEFISKALIZIRANI|nije fiskaliziran/i);
  assert.doesNotMatch(projects, /fiskaliziran|porezno potvrđene prihode/i);
  assert.doesNotMatch(main, /Dokumenti nisu fiskalizirani/i);
});

test("administrator help page covers application controls", () => {
  const help = fs.readFileSync(require.resolve("../public/pages/help.html"), "utf8");
  const main = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  const css = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");

  assert.match(help, /id="help-search"/);
  assert.match(help, /Prijava i odjava korisnika/);
  assert.match(help, /Brzi pregled cjelokupnog poslovanja/);
  assert.match(help, /Izrada poslovne ponude i planiranje posla/);
  assert.match(help, /Centralna baza ponavljajućih usluga i cijena/);
  assert.match(help, /Operativno planiranje i evidencija izvršenih radova/);
  assert.match(help, /Jedinstveni okvir za praćenje većeg posla/);
  assert.match(help, /Dokumentiranje naplate i evidentiranje uplata/);
  assert.match(help, /Kontrola artikala, zaliha i vrijednosti materijala/);
  assert.match(help, /Analiza poslovnih podataka za odabrano razdoblje/);
  assert.match(help, /Standardna pravila koja povezuju sve stranice/);
  assert.match(main, /page-summary/);
  assert.match(main, /pageContainer\.prepend\(summary\)/);
  assert.match(css, /\.page-summary/);
  assert.match(css, /font-size: \.78rem/);
  assert.match(help, /Nadzorna ploča/);
  assert.match(help, /Ponude/);
  assert.match(help, /Računi/);
  assert.match(help, /Postavke i korisnici/);
  assert.match(help, /Zajednički gumbi i pravila cijelog sustava/);
});


test("expense editing normalizes linked fields", () => {
  const crud = fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8");
  const expenseRoute = fs.readFileSync(require.resolve("../routes/expenseRoutes.js"), "utf8");

  assert.match(crud, /await ErpApi\.put\(.*state\.editingId.*body/s);
  assert.doesNotMatch(crud, /const update = Object\.fromEntries\(new FormData\(form\)\)/);
  assert.match(expenseRoute, /normalizeExpenseRelations/);
  assert.match(expenseRoute, /mongoose\.isValidObjectId/);
  assert.match(expenseRoute, /update\[field\] = null/);
});

test("work orders can add service items", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/work-orders.html"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/workOrderRoutes.js"), "utf8");

  assert.match(html, /id="work-order-items"/);
  assert.match(html, /workOrderLines = initLineItems/);
  assert.match(html, /body\.items = workOrderLines\.getItems/);
  assert.match(html, /workOrderLines\.setItems\(item\.items\)/);
  assert.match(route, /calculateOffer\(items, "0"\)/);
});

test("accounting page lists obligations and explains actions", () => {
  const accounting = fs.readFileSync(require.resolve("../public/pages/accounting.html"), "utf8");
  const sidebar = fs.readFileSync(require.resolve("../public/components/sidebar.html"), "utf8");
  const route = fs.readFileSync(require.resolve("../routes/accountingRoutes.js"), "utf8");

  assert.match(accounting, /Mjesečni obračun/);
  assert.doesNotMatch(accounting, /Primitci za obračun/);
  assert.doesNotMatch(accounting, /Troškovi za obračun/);
  assert.match(accounting, /calculateAccountingLiability\(autoSummary, values\)/);
  assert.match(accounting, /fallback\.expenseCosts/);
  assert.match(accounting, /Paušalni režim/);
  assert.match(accounting, /Izlazni PDV/);
  assert.match(accounting, /Mirovinsko osiguranje/);
  assert.match(accounting, /Prirez/);
  assert.match(accounting, /Procjena obveze/);
  assert.match(accounting, /data-bs-toggle="tooltip"/);
  assert.match(accounting, /Odaberite onaj režim koji je utvrđen rješenjem/);
  assert.match(route, /Payment\.find/);
  assert.match(route, /Expense\.find/);
  assert.match(route, /AccountingPeriod\.findOneAndUpdate/);
  assert.match(accounting, /accounting-load-status/);
  assert.match(accounting, /api\/reports\/summary/);
  assert.match(accounting, /saved\.item/);
  assert.match(accounting, /await loadPeriod\(\)/);
  assert.match(sidebar, /href="\/knjigovodstvo"/);
});

test("authenticated root redirect and login redirect use role destination", () => {
  const serverSource = fs.readFileSync(require.resolve("../server.js"), "utf8");
  const authSource = fs.readFileSync(require.resolve("../public/js/auth.js"), "utf8");

  assert.match(serverSource, /req\.session\?\.user/);
  assert.match(serverSource, /req\.session\.user\.role === "radnik"/);
  assert.match(serverSource, /"\/nadzorna-ploca"/);
  assert.match(serverSource, /app\.get\("\/index\.html"/);
  assert.match(serverSource, /return res\.redirect\(302, target\)/);
  assert.match(authSource, /result\.user\?\.role === "radnik"/);
  assert.match(authSource, /"\/klijenti"/);
});

test("clean page URLs serve their HTML and old links redirect with their query", async (t) => {
  const app = express();
  app.use(pageRoutes);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pages = {
    "/nadzorna-ploca": "dashboard",
    "/klijenti": "clients",
    "/ponude": "offers",
    "/radni-nalozi": "work-orders",
    "/cjenik-usluga": "services",
    "/projekti": "projects",
    "/racuni": "invoices",
    "/materijal-i-skladiste": "materials",
    "/dobavljaci": "suppliers",
    "/troskovi": "expenses",
    "/alat-i-oprema": "equipment",
    "/dokumentacija": "documents",
    "/izvjestaji": "reports",
    "/kalkulator-isplativosti": "calculator",
    "/postavke": "settings",
    "/pomoc": "help",
    "/knjigovodstvo": "accounting",
  };
  for (const [url, page] of Object.entries(pages)) {
    const response = await fetch(`${base}${url}`);
    assert.equal(response.status, 200, url);
    assert.match(await response.text(), new RegExp(`data-page="${page}"`));
    const redirect = await fetch(`${base}/pages/${page}.html?view=example`, { redirect: "manual" });
    assert.equal(redirect.status, 302, page);
    assert.equal(redirect.headers.get("location"), `${url}?view=example`);
  }
  const login = await fetch(`${base}/index.html?from=bookmark`, { redirect: "manual" });
  assert.equal(login.status, 302);
  assert.equal(login.headers.get("location"), "/?from=bookmark");
  assert.equal((await fetch(`${base}/nepoznata-stranica`)).status, 404);
});
