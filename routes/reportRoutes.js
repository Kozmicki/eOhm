const express = require("express");
const PDFDocument = require("pdfkit");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const WorkOrder = require("../models/WorkOrder");
const Material = require("../models/Material");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");
const { registerPdfFonts } = require("../services/pdfFonts");
const { estimatedLiabilities } = require("../services/accountingService");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

function dateFilter(req) {
  const query = {};
  if (req.query.from) {
    query.$gte = new Date(req.query.from);
    if (Number.isNaN(query.$gte.getTime())) throw Object.assign(new Error("Neispravan početni datum."), { status: 400 });
  }
  if (req.query.to) {
    const end = new Date(req.query.to);
    if (Number.isNaN(end.getTime())) throw Object.assign(new Error("Neispravan završni datum."), { status: 400 });
    end.setHours(23, 59, 59, 999);
    query.$lte = end;
  }
  if (query.$gte && query.$lte && query.$gte > query.$lte) {
    throw Object.assign(new Error("Početni datum mora biti prije završnog datuma."), { status: 400 });
  }
  return Object.keys(query).length ? query : undefined;
}

async function buildReport(req, { excludeZeroQuantityMaterials = false } = {}) {
  const range = dateFilter(req);
  const [invoices, payments, expenses, projects, orders, materials, liabilities] = await Promise.all([
    Invoice.find({ archived: false, status: { $nin: ["odbijen", "storniran"] }, ...(range ? { issueDate: range } : {}) }).populate("client", "name"),
    Payment.find(range ? { date: range } : {}),
    Expense.find({ archived: false, ...(range ? { date: range } : {}) }),
    Project.find({ archived: false }).populate("client", "name"),
    WorkOrder.find({ archived: false, ...(range ? { actualStart: range } : {}) }).populate("client", "name"),
    Material.find({}),
    estimatedLiabilities(req.query.from, req.query.to),
  ]);
  const revenue = payments.reduce((sum, item) => sum + toNumber(item.amount), 0);
  const expenseCosts = expenses.reduce((sum, item) => sum + (item.isOwnerDraw ? 0 : toNumber(item.amount)), 0);
  const laborHours = orders.reduce((sum, item) => sum + toNumber(item.laborHours), 0);
  const movementRange = range;
  const monthlyMaterialCosts = new Map();
  const excludedMaterialIds = new Set();
  const materialMovements = materials.map((material) => {
    const movements = material.movements.filter((movement) =>
      (movement.type === "izlaz" || ["StockAllocationReturn", "WorkOrderReturn", "WorkOrderLegacyReturn"].includes(movement.referenceType))
      && (!movementRange || !movement.date || (movement.date >= movementRange.$gte || !movementRange.$gte) && (movement.date <= movementRange.$lte || !movementRange.$lte)));
    const materialMonthlyCosts = new Map();
    const row = movements.reduce((row, movement) => {
      const sign = ["StockAllocationReturn", "WorkOrderReturn", "WorkOrderLegacyReturn"].includes(movement.referenceType) ? -1 : 1;
      row.quantity += sign * toNumber(movement.quantity);
      if (["WorkOrder", "WorkOrderLegacyReturn"].includes(movement.referenceType)) {
        row.unknownCostQuantity += sign * toNumber(movement.quantity);
      } else {
        const cost = sign * toNumber(movement.quantity) * toNumber(movement.unitPrice);
        row.value += cost;
        if (movement.date) {
          const month = `${movement.date.getFullYear()}-${String(movement.date.getMonth() + 1).padStart(2, "0")}`;
          materialMonthlyCosts.set(month, (materialMonthlyCosts.get(month) || 0) + cost);
        }
      }
      return row;
    }, { material: material.name, quantity: 0, unit: material.unit, value: 0, unknownCostQuantity: 0, count: movements.length });
    if (!excludeZeroQuantityMaterials || row.quantity !== 0) {
      for (const [month, cost] of materialMonthlyCosts) {
        monthlyMaterialCosts.set(month, (monthlyMaterialCosts.get(month) || 0) + cost);
      }
    } else if (row.count) {
      excludedMaterialIds.add(String(material._id));
    }
    return row;
  }).filter((row) => row.count && (!excludeZeroQuantityMaterials || row.quantity !== 0));
  const spentMaterial = materialMovements.reduce((sum, movement) => sum + movement.value, 0);
  const estimatedLiability = liabilities.reduce((sum, item) => sum + item.amount, 0);
  const costs = expenseCosts + spentMaterial + estimatedLiability;

  const clientRevenue = new Map();
  for (const invoice of invoices) {
    const name = invoice.client?.name || "Nepoznati klijent";
    clientRevenue.set(name, (clientRevenue.get(name) || 0) + toNumber(invoice.paidAmount));
  }

  const monthlyRevenue = new Map();
  for (const payment of payments) {
    const date = payment.date;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    monthlyRevenue.set(key, (monthlyRevenue.get(key) || 0) + toNumber(payment.amount));
  }
  const monthlyCosts = new Map(monthlyMaterialCosts);
  for (const expense of expenses.filter((item) => !item.isOwnerDraw)) {
    const key = `${expense.date.getFullYear()}-${String(expense.date.getMonth() + 1).padStart(2, "0")}`;
    monthlyCosts.set(key, (monthlyCosts.get(key) || 0) + toNumber(expense.amount));
  }
  for (const liability of liabilities) {
    monthlyCosts.set(liability.period, (monthlyCosts.get(liability.period) || 0) + liability.amount);
  }

  const serviceUsage = new Map();
  for (const invoice of invoices) {
    for (const item of invoice.items) {
      if (item.material || item.isMaterial) continue;
      const current = serviceUsage.get(item.name) || { name: item.name, count: 0, quantity: 0, revenue: 0 };
      current.count += 1;
      current.quantity += toNumber(item.quantity);
      current.revenue += toNumber(item.lineTotal);
      serviceUsage.set(item.name, current);
    }
  }

  const projectPerformance = projects.map((project) => {
    const projectRevenue = invoices.filter((invoice) => String(invoice.project) === project.id).reduce((sum, invoice) => sum + toNumber(invoice.paidAmount), 0);
    const projectOrders = orders.filter((order) => String(order.project) === project.id);
    const projectCosts = expenses.filter((expense) => !expense.isOwnerDraw && String(expense.project) === project.id).reduce((sum, expense) => sum + toNumber(expense.amount), 0)
      + projectOrders.reduce((sum, order) => sum + order.materials.reduce((cost, line) =>
        cost + (excludedMaterialIds.has(String(line.material)) ? 0 : toNumber(line.quantity) * toNumber(line.unitPrice)), 0), 0);
    return {
      id: project.id,
      name: project.name,
      client: project.client?.name || "",
      status: project.status,
      budget: toNumber(project.budget),
      revenue: projectRevenue,
      costs: projectCosts,
      profit: projectRevenue - projectCosts,
    };
  });

  return {
    revenue,
    costs,
    profit: revenue - costs,
    laborHours,
    expenseCosts,
    spentMaterial,
    estimatedLiability,
    liabilities,
    materialMovements,
    expenses: expenses.filter((item) => !item.isOwnerDraw)
      .sort((a, b) => b.date - a.date)
      .map((item) => ({ date: item.date, category: item.category, description: item.description, amount: toNumber(item.amount) })),
    monthlyRevenue: [...monthlyRevenue].map(([month, amount]) => ({ month, amount })),
    monthlyCosts: [...monthlyCosts].map(([month, amount]) => ({ month, amount })),
    clientRevenue: [...clientRevenue].map(([name, amount]) => ({ name, amount })),
    serviceUsage: [...serviceUsage.values()].sort((a, b) => b.count - a.count),
    projectPerformance,
    collections: {
      outstanding: invoices.reduce((sum, invoice) => sum + Math.max(0, toNumber(invoice.total) - toNumber(invoice.paidAmount)), 0),
      count: invoices.filter((invoice) => toNumber(invoice.paidAmount) < toNumber(invoice.total)).length,
    },
    invoiceCount: invoices.length,
  };
}

router.get("/summary", async (req, res, next) => {
  try {
    res.json({ success: true, ...(await buildReport(req)) });
  } catch (error) { next(error); }
});

router.get("/csv", async (req, res, next) => {
  try {
    const range = dateFilter(req);
    const cell = (value) => {
      if (typeof value === "number") {
        if (!Number.isFinite(value)) throw new Error("CSV sadrži neispravan broj.");
        return `"${value}"`;
      }
      const safe = String(value ?? "").replace(/^[\s]*[=+\-@]/, (prefix) => `'${prefix}`).replaceAll('"', '""');
      return `"${safe}"`;
    };
    let rows;
    let filename;
    if (req.query.type === "materials") {
      const report = await buildReport(req, { excludeZeroQuantityMaterials: true });
      rows = [["Materijal", "Količina", "Jedinica", "Poznati nabavni trošak", "Količina s nepoznatim troškom"]];
      rows.push(...report.materialMovements.map((item) => [item.material, item.quantity, item.unit, Number(item.value.toFixed(2)), item.unknownCostQuantity]));
      rows.push(["Ukupno poznati trošak", "", "", Number(report.spentMaterial.toFixed(2)), ""]);
      filename = "utroseni-materijal.csv";
    } else if (req.query.type === "expenses") {
      const items = await Expense.find({ archived: false, ...(range ? { date: range } : {}) }).populate("supplier", "name").sort({ date: 1 });
      rows = [["Datum", "Kategorija", "Opis", "Dobavljač", "Iznos", "Privatna isplata"]];
      rows.push(...items.map((item) => [item.date?.toISOString().slice(0, 10), item.category, item.description, item.supplier?.name || "", toNumber(item.amount).toFixed(2), item.isOwnerDraw ? "Da" : "Ne"]));
      filename = "troskovi.csv";
    } else {
      const items = await Invoice.find({ archived: false, ...(range ? { issueDate: range } : {}) }).populate("client", "name").sort({ issueDate: 1 });
      rows = [["Broj", "Datum", "Klijent", "Status dokumenta", "Status plaćanja", "Ukupan iznos", "Uplaćeno"]];
      rows.push(...items.map((invoice) => [invoice.number, invoice.issueDate?.toISOString().slice(0, 10), invoice.client?.name || "", invoice.status, invoice.paymentStatus, toNumber(invoice.total).toFixed(2), toNumber(invoice.paidAmount).toFixed(2)]));
      filename = "racuni.csv";
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(`\ufeff${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`);
  } catch (error) { next(error); }
});

router.get("/pdf", async (req, res, next) => {
  try {
    const report = await buildReport(req, { excludeZeroQuantityMaterials: true });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="izvjestaj-poslovanja.pdf"');
    const pdf = new PDFDocument({ margin: 48, size: "A4" });
    registerPdfFonts(pdf);
    pdf.pipe(res);
    pdf.font("ErpSans-Bold").fontSize(20).text("Interni izvještaj poslovanja", { align: "center" });
    pdf.font("ErpSans").fontSize(9).fillColor("#991b1b").text("Evidencijski podaci; nisu porezno potvrđeni.", { align: "center" }).fillColor("#111827");
    pdf.text("Materijali s ukupnom količinom 0 izostavljeni su iz popisa i troškova.");
    pdf.moveDown();
    pdf.font("ErpSans").fontSize(11)
      .text(`Prihodi: ${report.revenue.toFixed(2)} EUR`)
      .text(`Troškovi (uključuju materijal i procijenjene obveze): ${report.costs.toFixed(2)} EUR`)
      .text(`Razlika: ${report.profit.toFixed(2)} EUR`)
      .text(`Interno evidentirani neplaćeni nacrti: ${report.collections.outstanding.toFixed(2)} EUR`)
      .text(`Radni sati: ${report.laborHours.toFixed(2)}`)
      .text(`Utrošeni materijal: ${report.spentMaterial.toFixed(2)} EUR`);
    pdf.text(`Procijenjene obveze: ${report.estimatedLiability.toFixed(2)} EUR`);
    pdf.moveDown().font("ErpSans-Bold").text("Utrošeni materijal");
    pdf.font("ErpSans").fontSize(9);
    if (!report.materialMovements.length) pdf.text("Nema podataka.");
    for (const material of report.materialMovements) {
      pdf.text(`${material.material} · ${material.quantity.toFixed(2)} ${material.unit} · Poznati nabavni trošak ${material.value.toFixed(2)} EUR${material.unknownCostQuantity ? ` · Nepoznat trošak za ${material.unknownCostQuantity.toFixed(2)} ${material.unit}` : ""}`);
    }
    if (report.liabilities.length) {
      pdf.moveDown().font("ErpSans-Bold").text("Procijenjene obveze");
      pdf.font("ErpSans").fontSize(9);
      for (const liability of report.liabilities) {
        pdf.text(`${liability.period} · ${liability.amount.toFixed(2)} EUR`);
      }
    }
    pdf.moveDown().font("ErpSans-Bold").text("Profitabilnost projekata");
    pdf.font("ErpSans").fontSize(9);
    for (const project of report.projectPerformance) {
      pdf.text(`${project.name} · ${project.client} · Prihodi ${project.revenue.toFixed(2)} EUR · Troškovi ${project.costs.toFixed(2)} EUR · Rezultat ${project.profit.toFixed(2)} EUR`);
    }
    pdf.moveDown().font("ErpSans-Bold").text("Najčešće usluge u internim nacrtima");
    pdf.font("ErpSans").fontSize(9);
    for (const service of report.serviceUsage.slice(0, 30)) {
      pdf.text(`${service.name} · ${service.count} stavki · ${service.quantity.toFixed(2)} jedinica · ${service.revenue.toFixed(2)} EUR`);
    }
    pdf.end();
  } catch (error) { next(error); }
});

module.exports = router;
