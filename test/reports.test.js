const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("material report nets legacy work order returns against issued quantities", () => {
  const route = fs.readFileSync(require.resolve("../routes/reportRoutes.js"), "utf8");
  assert.match(route, /WorkOrderReturn/);
  assert.match(route, /WorkOrderLegacyReturn/);
  assert.match(route, /const returned = \["StockAllocationReturn", "WorkOrderReturn", "WorkOrderLegacyReturn"\]/);
});

test("reports display filtered expenses safely below material usage", async () => {
  const nodes = {};
  for (const id of ["from", "to", "report-cards", "client-revenue", "service-usage", "material-usage", "report-expenses", "report-deadlines", "load-report", "invoice-export", "expense-export", "material-export", "pdf-export"]) {
    nodes[`#${id}`] = { value: "", innerHTML: "", addEventListener(name, callback) { this[name] = callback; } };
  }
  const report = {
    revenue: 0, costs: 12.5, profit: -12.5, spentMaterial: 0,
    collections: { outstanding: 0, count: 0 }, clientRevenue: [], serviceUsage: [], materialMovements: [],
    expenses: [{ date: "2026-03-10T12:00:00Z", category: "gorivo", description: "<test>", amount: 12.5 }],
    liabilities: [{ period: "2026-03", amount: 52.3 }],
    upcomingDeadlines: [{ date: "2026-04-15T12:00:00Z", type: "Dospijeće računa", number: "RAC-1", client: "Klijent" }],
  };
  const context = {
    document: { querySelector: (selector) => nodes[selector] },
    ErpApi: { get: async () => report },
    escapeErpHtml: (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
    URLSearchParams, Intl, location: {}, open: (url, target, features) => context.opened = { url, target, features },
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/reports.js"), "utf8"), context);
  await new Promise(setImmediate);
  assert.match(nodes["#report-expenses"].innerHTML, /gorivo/);
  assert.match(nodes["#report-expenses"].innerHTML, /&lt;test&gt;/);
  assert.match(nodes["#report-expenses"].innerHTML, /12,50/);
  assert.match(nodes["#report-expenses"].innerHTML, /Procjena obveze/);
  assert.match(nodes["#report-expenses"].innerHTML, /2026-03/);
  assert.match(nodes["#report-expenses"].innerHTML, /52,30/);
  assert.match(nodes["#report-deadlines"].innerHTML, /Dospijeće računa/);
  assert.match(nodes["#report-deadlines"].innerHTML, /RAC-1/);
  assert.match(nodes["#material-usage"].innerHTML, /Nema podataka\./);
  report.materialMovements = [
    { material: "Kabel", quantity: 0, unit: "metar", value: 0, unknownCostQuantity: 0 },
    { material: "Ormar", quantity: 0, unit: "komad", value: 0, unknownCostQuantity: 0 },
  ];
  await context.loadReport();
  assert.match(nodes["#material-usage"].innerHTML, /Nema podataka\./);
  report.materialMovements[1].quantity = 1;
  await context.loadReport();
  assert.match(nodes["#material-usage"].innerHTML, /Ormar/);
  assert.doesNotMatch(nodes["#material-usage"].innerHTML, /Nema podataka\./);
  report.materialMovements[1].quantity = -1;
  await context.loadReport();
  assert.match(nodes["#material-usage"].innerHTML, /Ormar/);
  report.materialMovements[1].quantity = 0;
  await context.loadReport();
  assert.match(nodes["#material-usage"].innerHTML, /Nema podataka\./);
  assert.match(nodes["#report-expenses"].innerHTML, /gorivo/);
  const html = fs.readFileSync(require.resolve("../public/pages/reports.html"), "utf8");
  assert.ok(html.indexOf('id="material-usage"') < html.indexOf('id="report-expenses"'));
  nodes["#from"].value = "2026-03-01";
  nodes["#to"].value = "2026-03-31";
  nodes["#material-export"].click();
  assert.equal(context.location.href, "/api/reports/csv?type=materials&from=2026-03-01&to=2026-03-31");
  assert.match(html, /id="material-export"/);
  nodes["#pdf-export"].click();
  assert.equal(context.opened.url, "/api/reports/pdf?from=2026-03-01&to=2026-03-31");
  assert.equal(context.opened.target, "_blank");
  assert.equal(context.opened.features, "noopener");
});
