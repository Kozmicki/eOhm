const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("reports display filtered expenses safely below material usage", async () => {
  const nodes = {};
  for (const id of ["from", "to", "report-cards", "client-revenue", "project-profitability", "service-usage", "material-usage", "report-expenses", "load-report", "invoice-export", "expense-export", "pdf-export"]) {
    nodes[`#${id}`] = { value: "", innerHTML: "", addEventListener() {} };
  }
  const context = {
    document: { querySelector: (selector) => nodes[selector] },
    ErpApi: { get: async () => ({
      revenue: 0, costs: 12.5, profit: -12.5, laborHours: 0, spentMaterial: 0,
      collections: { outstanding: 0, count: 0 }, clientRevenue: [], projectPerformance: [], serviceUsage: [], materialMovements: [],
      expenses: [{ date: "2026-03-10T12:00:00Z", category: "gorivo", description: "<test>", amount: 12.5 }],
      liabilities: [{ period: "2026-03", amount: 52.3 }],
    }) },
    escapeErpHtml: (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
    URLSearchParams, Intl,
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
  const html = fs.readFileSync(require.resolve("../public/pages/reports.html"), "utf8");
  assert.ok(html.indexOf('id="material-usage"') < html.indexOf('id="report-expenses"'));
});
