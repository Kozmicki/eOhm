const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const PDFDocument = require("pdfkit");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const WorkOrder = require("../models/WorkOrder");
const Material = require("../models/Material");
const AccountingPeriod = require("../models/AccountingPeriod");
const User = require("../models/User");
const reportRoutes = require("../routes/reportRoutes");
const { errorHandler } = require("../middleware/errorHandler");

function query(value) {
  return {
    populate() { return this; },
    sort() { return this; },
    select() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

test("material CSV and PDF exclude zero-quantity materials from rows and costs", async (t) => {
  const movement = (type, quantity, unitPrice, date, referenceType) =>
    ({ type, quantity, unitPrice, date: new Date(date), referenceType });
  const materials = [
    { _id: "zero", name: "Vraceni materijal", unit: "komad", movements: [
      movement("izlaz", 3, 9, "2026-03-10"),
      movement("ulaz", 3, 4, "2026-04-10", "StockAllocationReturn"),
    ] },
    { _id: "active", name: "Kabel", unit: "metar", movements: [
      movement("izlaz", 2, 5, "2026-03-10"),
      movement("ulaz", 1, 5, "2026-04-10", "StockAllocationReturn"),
    ] },
    { _id: "negative", name: "Povrat", unit: "komad", movements: [
      movement("ulaz", 1, 8, "2026-04-10", "StockAllocationReturn"),
    ] },
    { _id: "unknown", name: "=Stari materijal", unit: "komad", movements: [
      movement("izlaz", 2, 0, "2026-03-10", "WorkOrder"),
    ] },
  ];
  const data = [
    [Invoice, []],
    [Payment, []],
    [Expense, [{ date: new Date("2026-03-10"), amount: 40, category: "Gorivo", description: "Test" }]],
    [Project, [{ id: "p1", name: "Projekt", budget: 0 }]],
    [WorkOrder, [{ project: "p1", laborHours: 0, materials: [
      { material: "zero", quantity: 3, unitPrice: 9 },
      { material: "active", quantity: 2, unitPrice: 5 },
    ] }]],
    [Material, materials],
    [AccountingPeriod, []],
  ];
  for (const [model, rows] of data) t.mock.method(model, "find", () => query(rows));
  t.mock.method(User, "findById", () => query({ active: true, role: "administrator" }));
  const originalText = PDFDocument.prototype.text;
  const pdfText = [];
  t.mock.method(PDFDocument.prototype, "text", function (value, ...args) {
    pdfText.push(String(value));
    return originalText.call(this, value, ...args);
  });
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-report-export-secret";
  t.after(() => {
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });
  const token = jwt.sign({ sub: "test-user", role: "administrator" }, process.env.JWT_SECRET, { algorithm: "HS256", issuer: "elektro-erp" });
  const app = express();
  app.use((req, res, next) => {
    req.session = { user: { id: "test-user", role: "administrator" }, authToken: token };
    next();
  });
  app.use("/api/reports", reportRoutes);
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/reports`;

  const summary = await (await fetch(`${base}/summary`)).json();
  assert.equal(summary.spentMaterial, 12);
  assert.equal(summary.costs, 52);
  assert.equal(summary.projectPerformance[0].costs, 37);

  const response = await fetch(`${base}/csv?type=materials`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /utroseni-materijal\.csv/);
  const csv = await response.text();
  assert.doesNotMatch(csv, /Vraceni materijal/);
  assert.match(csv, /"Kabel";"1";"metar";"5";"0"/);
  assert.match(csv, /"Povrat";"-1";"komad";"-8";"0"/);
  assert.match(csv, /"'=Stari materijal";"2";"komad";"0";"2"/);
  assert.match(csv, /"Ukupno poznati trošak";"";"";"-3";""/);

  const march = await (await fetch(`${base}/csv?type=materials&from=2026-03-01&to=2026-03-31`)).text();
  assert.match(march, /"Vraceni materijal";"3";"komad";"27"/);
  assert.doesNotMatch(march, /"Povrat"/);

  const pdf = await fetch(`${base}/pdf`);
  assert.equal(pdf.status, 200);
  assert.ok((await pdf.arrayBuffer()).byteLength > 0);
  assert.ok(pdfText.some((line) => line.includes("Troškovi (uključuju materijal i procijenjene obveze): 37.00 EUR")));
  assert.ok(pdfText.includes("Razlika: -37.00 EUR"));
  assert.ok(pdfText.includes("Utrošeni materijal: -3.00 EUR"));
  assert.ok(pdfText.some((line) => line.includes("Projekt") && line.includes("Troškovi 10.00 EUR")));
  assert.ok(pdfText.some((line) => line.startsWith("Kabel")));
  assert.ok(!pdfText.some((line) => line.startsWith("Vraceni materijal")));

  const emptyCsv = await (await fetch(`${base}/csv?type=materials&to=2000-01-01`)).text();
  assert.match(emptyCsv, /"Ukupno poznati trošak";"";"";"0";""/);
  assert.doesNotMatch(emptyCsv, /Kabel|Vraceni materijal|Povrat|Stari materijal/);
  pdfText.length = 0;
  const emptyPdf = await fetch(`${base}/pdf?to=2000-01-01`);
  assert.equal(emptyPdf.status, 200);
  await emptyPdf.arrayBuffer();
  assert.ok(pdfText.includes("Nema podataka."));

  const invoiceCsv = await fetch(`${base}/csv`);
  const expenseCsv = await fetch(`${base}/csv?type=expenses`);
  assert.match(invoiceCsv.headers.get("content-disposition"), /racuni\.csv/);
  assert.match(await expenseCsv.text(), /Gorivo/);
});
