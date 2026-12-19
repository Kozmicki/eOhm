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

test("invoice creation loads items from selected offer", () => {
  const invoices = fs.readFileSync(require.resolve("../public/js/invoices.js"), "utf8");
  const invoiceRoute = fs.readFileSync(require.resolve("../routes/invoiceRoutes.js"), "utf8");

  assert.match(invoices, /loadOfferItems/);
  assert.match(invoices, /invoiceLines\.setItems\(offer\.items/);
  assert.match(invoices, /invoiceLines\.setOfferLocked\(true\)/);
  assert.match(invoiceRoute, /Offer\.findById\(req\.body\.offer\)/);
  assert.match(invoiceRoute, /items = offer\.items/);
});

test("offer conversion copies items and totals to work order", () => {
  const offerRoute = fs.readFileSync(require.resolve("../routes/offerRoutes.js"), "utf8");
  const workOrderModel = fs.readFileSync(require.resolve("../models/WorkOrder.js"), "utf8");
  const pdfRoute = fs.readFileSync(require.resolve("../routes/pdfRoutes.js"), "utf8");

  assert.match(offerRoute, /items: offer\.items\.map/);
  assert.match(offerRoute, /subtotal: offer\.subtotal/);
  assert.match(offerRoute, /total: offer\.total/);
  assert.match(workOrderModel, /items: \{ type: \[workOrderItemSchema\]/);
  assert.match(pdfRoute, /createBusinessDocument\("Radni nalog"/);
  assert.match(pdfRoute, /item\.items, item/);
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
