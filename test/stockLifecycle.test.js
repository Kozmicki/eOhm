const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");
const jwt = require("jsonwebtoken");
const Client = require("../models/Client");
const User = require("../models/User");
const Material = require("../models/Material");
const BusinessSettings = require("../models/BusinessSettings");
const Expense = require("../models/Expense");
const AccountingPeriod = require("../models/AccountingPeriod");
const Payment = require("../models/Payment");
const offerRoutes = require("../routes/offerRoutes");
const invoiceRoutes = require("../routes/invoiceRoutes");
const workOrderRoutes = require("../routes/workOrderRoutes");
const reportRoutes = require("../routes/reportRoutes");
const accountingRoutes = require("../routes/accountingRoutes");
const calculateAccountingLiability = require("../public/js/accounting-calculation");
const { errorHandler } = require("../middleware/errorHandler");

test("linked documents consume stock once and restore it only after the last document", { skip: !process.env.TEST_MONGO_URI }, async (t) => {
  const dbName = `e_stock_${process.pid}_${Date.now()}`;
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => { await mongoose.connection.db.dropDatabase(); await mongoose.disconnect(); });
  process.env.JWT_SECRET = "test-only-stock-lifecycle-secret";
  const user = await User.create({ name: "Test", email: "test@example.invalid", passwordHash: "unused", role: "administrator" });
  const manager = await User.create({ name: "Manager", email: "manager@example.invalid", passwordHash: "unused", role: "manager" });
  const client = await Client.create({ name: "Test klijent" });
  await BusinessSettings.create({ name: "Test", taxStatus: "nije u sustavu PDV-a" });
  await Expense.create({ category: "gorivo", description: "Gorivo", amount: "20", date: new Date() });
  await Expense.create({ category: "ostali poslovni troškovi", description: "Isplata", amount: "100", date: new Date(), isOwnerDraw: true });
  const material = await Material.create({ name: "Ormar", code: "M-1", quantity: "10", salePrice: "20", purchasePrice: "5" });
  const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { algorithm: "HS256", issuer: "elektro-erp" });
  const managerToken = jwt.sign({ sub: manager.id, role: manager.role }, process.env.JWT_SECRET, { algorithm: "HS256", issuer: "elektro-erp" });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const selected = req.headers["x-test-manager"] ? manager : user;
    req.session = { user: { id: selected.id, role: selected.role }, authToken: selected === manager ? managerToken : token };
    next();
  });
  app.use("/api/offers", offerRoutes);
  app.use("/api/invoices", invoiceRoutes);
  app.use("/api/work-orders", workOrderRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/accounting", accountingRoutes);
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  async function request(method, path, body) {
    const response = await fetch(url + path, { method, headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const result = await response.json();
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${result.message}`);
    return result;
  }
  async function stock(expected) {
    assert.equal((await Material.findById(material.id)).quantity.toString(), String(expected));
  }
  const line = (count) => ({ material: material.id, isMaterial: true, name: "Ormar", quantity: String(count), unitPrice: "0", discountPercent: "0" });
  const createOffer = (count) => request("POST", "/api/offers", {
    client: client.id, issueDate: "2026-01-01", validUntil: "2026-12-31", items: [line(count)],
  });
  const offer = (await createOffer(3)).item;
  await stock(10);
  assert.equal(offer.items[0].unitPrice.$numberDecimal, "20.00");
  let report = await request("GET", "/api/reports/summary");
  assert.equal(report.materialMovements.length, 0);
  assert.equal(report.costs, 20);
  assert.equal(report.profit, -20);
  assert.equal(report.expenses.length, 1);
  assert.equal(report.expenses[0].description, "Gorivo");
  assert.equal(report.expenses[0].amount, 20);
  const invoice = (await request("POST", "/api/invoices", {
    client: client.id, offer: offer._id, issueDate: "2026-01-01", dueDate: "2026-12-31",
  })).item;
  await stock(7);
  report = await request("GET", "/api/reports/summary");
  assert.equal(report.materialMovements[0].quantity, 3);
  assert.equal(report.materialMovements[0].value, 15);
  assert.equal(report.costs, 35);
  assert.equal(report.profit, -35);
  const date = new Date();
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  assert.equal(report.monthlyCosts.find((row) => row.month === month).amount, 35);
  await request("PATCH", `/api/offers/${offer._id}/status`, { status: "poslana" });
  await request("PATCH", `/api/offers/${offer._id}/status`, { status: "odbijena" });
  await stock(7);
  await request("PATCH", `/api/invoices/${invoice._id}/status`, { status: "storniran" });
  await stock(10);

  const offer2 = (await createOffer(3)).item;
  await request("PATCH", `/api/offers/${offer2._id}/status`, { status: "poslana" });
  await stock(10);
  await request("PATCH", `/api/offers/${offer2._id}/status`, { status: "prihvaćena" });
  await stock(7);
  const order = (await request("POST", `/api/offers/${offer2._id}/convert`, {})).item;
  assert.equal(order.items[0].name, "Ormar");
  assert.equal(String(order.items[0].material), material.id);
  assert.equal(order.total.$numberDecimal, offer2.total.$numberDecimal);
  await request("POST", `/api/work-orders/${order._id}/materials`, { material: material.id, quantity: "2" });
  await stock(7);
  await request("POST", `/api/work-orders/${order._id}/materials`, { material: material.id, quantity: "2" });
  await stock(6);
  await request("PATCH", `/api/offers/${offer2._id}/status`, { status: "stornirana" });
  await stock(6);
  await request("POST", `/api/work-orders/${order._id}/permanent-delete`, {});
  await stock(10);
  report = await request("GET", "/api/reports/summary");
  assert.equal(report.materialMovements[0].quantity, 0);
  assert.equal(report.materialMovements[0].value, 0);
  assert.equal(report.costs, 20);
  assert.equal(report.profit, -20);
  assert.equal(report.monthlyCosts.find((row) => row.month === month).amount, 20);
  const earlierReport = await request("GET", "/api/reports/summary?to=2000-01-01");
  assert.equal(earlierReport.costs, 0);
  assert.equal(earlierReport.spentMaterial, 0);
  assert.deepEqual(earlierReport.expenses, []);

  const error = await fetch(`${url}/api/offers`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client: client.id, issueDate: "2026-01-01", validUntil: "2026-12-31", items: [line(11)] }),
  });
  assert.equal(error.status, 409);
  await stock(10);

  const draft = (await createOffer(3)).item;
  await request("PUT", `/api/offers/${draft._id}`, { items: [line(4)] });
  await stock(10);
  await request("PUT", `/api/offers/${draft._id}`, { items: [line(2)] });
  await stock(10);
  await request("POST", `/api/offers/${draft._id}/permanent-delete`, {});
  await stock(10);

  const directInvoice = (await request("POST", "/api/invoices", {
    client: client.id, issueDate: "2026-01-01", dueDate: "2026-12-31", items: [line(2)],
  })).item;
  await stock(8);
  await request("PUT", `/api/invoices/${directInvoice._id}`, { items: [line(4)] });
  await stock(6);
  await request("PATCH", `/api/invoices/${directInvoice._id}/status`, { status: "storniran" });
  await stock(10);

  const candidates = await Promise.all([createOffer(6), createOffer(6)]);
  await Promise.all(candidates.map(({ item }) => request("PATCH", `/api/offers/${item._id}/status`, { status: "poslana" })));
  const concurrent = await Promise.all(candidates.map(({ item }) => fetch(`${url}/api/offers/${item._id}/status`, {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "prihvaćena" }),
  })));
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 409]);
  const successful = await concurrent.find((response) => response.ok).json();
  await stock(4);
  await request("POST", `/api/offers/${successful.item._id}/permanent-delete`, {});
  await stock(10);

  const secondMaterial = await Material.create({ name: "Kabel", code: "M-2", quantity: "1", salePrice: "4", purchasePrice: "2" });
  const rollback = await fetch(`${url}/api/invoices`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client: client.id, issueDate: "2026-01-01", dueDate: "2026-12-31", items: [
      line(2), { ...line(2), material: secondMaterial.id },
    ] }),
  });
  assert.equal(rollback.status, 409);
  await stock(10);
  assert.equal((await Material.findById(secondMaterial.id)).quantity.toString(), "1");

  const shared = (await createOffer(3)).item;
  const invoice1 = (await request("POST", "/api/invoices", { client: client.id, offer: shared._id })).item;
  const invoice2 = (await request("POST", "/api/invoices", { client: client.id, offer: shared._id })).item;
  await request("PATCH", `/api/offers/${shared._id}/status`, { status: "poslana" });
  const cancelled = await Promise.all([
    fetch(`${url}/api/offers/${shared._id}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "odbijena" }) }),
    ...[invoice1, invoice2].map((invoice) => fetch(`${url}/api/invoices/${invoice._id}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "storniran" }) })),
  ]);
  assert.deepEqual(cancelled.map((response) => response.status), [200, 200, 200]);
  await stock(10);

  const standaloneOrder = (await request("POST", "/api/work-orders", { client: client.id })).item;
  await request("POST", `/api/work-orders/${standaloneOrder._id}/materials`, { material: material.id, quantity: "2" });
  await stock(8);
  await request("POST", `/api/work-orders/${standaloneOrder._id}/permanent-delete`, {});
  await stock(10);

  const pending = (await createOffer(2)).item;
  const pendingInvoice = (await request("POST", "/api/invoices", { client: client.id, offer: pending._id })).item;
  await stock(8);
  await request("PATCH", `/api/invoices/${pendingInvoice._id}/status`, { status: "storniran" });
  await stock(10);
  await request("PATCH", `/api/offers/${pending._id}/status`, { status: "poslana" });
  await request("PATCH", `/api/offers/${pending._id}/status`, { status: "prihvaćena" });
  await stock(8);
  await request("PATCH", `/api/offers/${pending._id}/status`, { status: "stornirana" });
  await stock(10);

  const attachOffer = (await createOffer(2)).item;
  const editableInvoice = (await request("POST", "/api/invoices", {
    client: client.id, items: [{ name: "Usluga", quantity: "1", unitPrice: "10" }],
  })).item;
  await request("PUT", `/api/invoices/${editableInvoice._id}`, { offer: attachOffer._id });
  await stock(8);
  await request("PATCH", `/api/invoices/${editableInvoice._id}/status`, { status: "storniran" });
  await stock(10);

  const simultaneousInvoices = await Promise.all([1, 2].map(() => request("POST", "/api/invoices", {
    client: client.id, items: [line(1)],
  })));
  assert.notEqual(simultaneousInvoices[0].item.number, simultaneousInvoices[1].item.number);
  await stock(8);
  await Promise.all(simultaneousInvoices.map(({ item }) => request("PATCH", `/api/invoices/${item._id}/status`, { status: "storniran" })));
  await stock(10);

  await Payment.create({ invoice: invoice._id, amount: "1000", date: new Date(2024, 1, 2, 12) });
  await Expense.create({ category: "gorivo", description: "Veljača", amount: "200", date: new Date(2024, 1, 2, 12) });
  await AccountingPeriod.create([
    { period: "2024-02", regime: "stvarni", personalDeduction: "100", incomeTaxRate: "20", surtaxRate: "10",
      vatOutput: "25", vatInput: "10", pensionContribution: "30", healthContribution: "20", otherContributions: "5", paidAmount: "50" },
    { period: "2024-03", regime: "pausalni", fixedTaxAmount: "40", healthContribution: "10" },
  ]);
  const partial = await request("GET", "/api/reports/summary?from=2024-02-15&to=2024-02-18");
  const accountingSummary = (await request("GET", "/api/accounting/summary?period=2024-02")).summary;
  const storedPeriod = await AccountingPeriod.findOne({ period: "2024-02" });
  assert.equal(calculateAccountingLiability(accountingSummary, storedPeriod).total, partial.estimatedLiability);
  assert.equal(partial.revenue, 0);
  assert.equal(partial.expenseCosts, 0);
  assert.equal(partial.estimatedLiability, 224);
  assert.equal(partial.costs, 224);
  assert.equal(partial.profit, -224);
  assert.deepEqual(partial.liabilities, [{ period: "2024-02", amount: 224 }]);
  assert.equal(partial.monthlyCosts.find((row) => row.month === "2024-02").amount, 224);
  const all = await request("GET", "/api/reports/summary");
  assert.equal(all.estimatedLiability, 274);
  assert.equal(all.costs, 494);
  const managerReport = await fetch(`${url}/api/reports/summary?from=2024-03-01&to=2024-03-31`, { headers: { "x-test-manager": "1" } });
  assert.equal(managerReport.status, 200);
  assert.equal((await managerReport.json()).estimatedLiability, 50);
  const noSavedMonth = await request("GET", "/api/reports/summary?from=2024-04-01&to=2024-04-30");
  assert.equal(noSavedMonth.estimatedLiability, 0);
  const pdf = await fetch(`${url}/api/reports/pdf?from=2024-02-15&to=2024-02-18`);
  assert.equal(pdf.status, 200);
  assert.equal((await pdf.arrayBuffer()).byteLength > 0, true);
});
