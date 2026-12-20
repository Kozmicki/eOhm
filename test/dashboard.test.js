const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

async function renderDashboard(report) {
  const nodes = Object.fromEntries(["summary-cards", "activities", "deadlines", "monthly-chart", "expense-chart"].map((id) => [`#${id}`, { innerHTML: "" }]));
  const charts = [];
  const dashboard = {
    summary: { revenue: 999, expenses: 999, profit: 0, activeProjects: 2, openOffers: 3, unpaidInvoices: 99, completedOrders: 4 },
    monthlyRevenue: [{ month: "2026-01", amount: 999 }, { month: "2026-02", amount: 999 }],
    recentActivities: [], upcomingDeadlines: [],
  };
  const context = {
    document: { querySelector: (selector) => nodes[selector] },
    ErpApi: { get: async (url) => {
      if (url === "/api/dashboard") return dashboard;
      if (url === "/api/reports/summary") {
        if (report instanceof Error) throw report;
        return report;
      }
      throw new Error(`Unexpected URL: ${url}`);
    } },
    escapeErpHtml: (value) => String(value),
    Intl,
    Chart: function (canvas, config) { charts.push({ canvas, config }); },
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/dashboard.js"), "utf8"), context);
  await new Promise(setImmediate);
  return { nodes, charts };
}

test("dashboard financial cards and charts use unfiltered report data", async () => {
  const report = {
    revenue: 100.5, costs: 70, profit: 30.5, collections: { count: 5 },
    monthlyRevenue: [{ month: "2026-01", amount: 100.5 }],
    expenses: [{ category: "Gorivo", amount: 10 }, { category: "Gorivo", amount: 5 }],
    spentMaterial: 20, estimatedLiability: 35,
  };
  const { nodes, charts } = await renderDashboard(report);
  const cards = nodes["#summary-cards"].innerHTML;
  for (const value of ["100,50", "70,00", "30,50", ">5</h2>"]) assert.ok(cards.includes(value), value);
  assert.doesNotMatch(cards, /999|>99<\/h2>/);
  assert.equal((cards.match(/class="metric-icon"/g) || []).length, 7);
  assert.deepEqual(Array.from(charts[0].config.data.datasets[0].data), [100.5, 0]);
  assert.deepEqual(Array.from(charts[1].config.data.labels), ["Gorivo", "Utrošeni materijal", "Procijenjene obveze"]);
  assert.deepEqual(Array.from(charts[1].config.data.datasets[0].data), [15, 20, 35]);
});

test("dashboard shows an error when the report cannot be loaded", async () => {
  const { nodes, charts } = await renderDashboard(new Error("Izvještaj nije dostupan."));
  assert.match(nodes["#summary-cards"].innerHTML, /Izvještaj nije dostupan/);
  assert.equal(charts.length, 0);
});

test("negative material costs remain negative in the expense chart", async () => {
  const { charts } = await renderDashboard({
    revenue: 0, costs: -5, profit: 5, collections: { count: 0 },
    monthlyRevenue: [], expenses: [], spentMaterial: -5, estimatedLiability: 0,
  });
  assert.equal(charts[1].config.type, "bar");
  assert.deepEqual(Array.from(charts[1].config.data.datasets[0].data), [-5, 0]);
});
