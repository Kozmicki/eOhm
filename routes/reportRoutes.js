const express = require("express");
const Invoice = require("../models/Invoice");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const WorkOrder = require("../models/WorkOrder");
const Material = require("../models/Material");
const Service = require("../models/Service");
const { requireAuth } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

function dateFilter(req) {
  const query = {};
  if (req.query.from) query.$gte = new Date(req.query.from);
  if (req.query.to) {
    const end = new Date(req.query.to);
    end.setHours(23, 59, 59, 999);
    query.$lte = end;
  }
  return Object.keys(query).length ? query : undefined;
}

router.get("/summary", async (req, res, next) => {
  try {
    const issuedAt = dateFilter(req);
    const invoiceQuery = { archived: false, ...(issuedAt ? { issueDate: issuedAt } : {}) };
    const expenseQuery = { archived: false, ...(issuedAt ? { date: issuedAt } : {}) };
    const [invoices, expenses, projects, orders, materials] = await Promise.all([
      Invoice.find(invoiceQuery).populate("client", "name"),
      Expense.find(expenseQuery),
      Project.find({ archived: false }).populate("client", "name"),
      WorkOrder.find({ archived: false }).populate("client", "name"),
      Material.find({ archived: false }),
    ]);
    const revenue = invoices.reduce((sum, item) => sum + toNumber(item.paidAmount), 0);
    const costs = expenses.reduce((sum, item) => sum + (item.isOwnerDraw ? 0 : toNumber(item.amount)), 0);
    const laborHours = orders.reduce((sum, item) => sum + toNumber(item.laborHours), 0);
    const spentMaterial = materials.reduce((sum, item) => sum + item.movements.filter((move) => move.type === "izlaz").reduce((movementSum, move) => movementSum + toNumber(move.quantity) * toNumber(move.unitPrice), 0), 0);

    const clientRevenue = {};
    for (const invoice of invoices) {
      const name = invoice.client?.name || "Nepoznati klijent";
      clientRevenue[name] = (clientRevenue[name] || 0) + toNumber(invoice.paidAmount);
    }

    res.json({
      success: true,
      revenue,
      costs,
      profit: revenue - costs,
      laborHours,
      spentMaterial,
      clientRevenue: Object.entries(clientRevenue).map(([name, amount]) => ({ name, amount })),
      projects: projects.map((project) => ({ id: project.id, name: project.name, status: project.status, budget: toNumber(project.budget) })),
      invoiceCount: invoices.length,
    });
  } catch (error) { next(error); }
});

router.get("/csv", async (req, res, next) => {
  try {
    const issuedAt = dateFilter(req);
    const query = { archived: false, ...(issuedAt ? { issueDate: issuedAt } : {}) };
    const invoices = await Invoice.find(query).populate("client", "name");
    const lines = ["Broj;Datum;Klijent;Status;Ukupan iznos;Uplaćeno"];
    for (const invoice of invoices) {
      lines.push([invoice.number, invoice.issueDate?.toISOString().slice(0, 10), invoice.client?.name || "", invoice.status, toNumber(invoice.total).toFixed(2), toNumber(invoice.paidAmount).toFixed(2)].join(";"));
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="racuni.csv"');
    res.send(`\ufeff${lines.join("\n")}`);
  } catch (error) { next(error); }
});

module.exports = router;
