const express = require("express");
const Project = require("../models/Project");
const Client = require("../models/Client");
const Expense = require("../models/Expense");
const Invoice = require("../models/Invoice");
const WorkOrder = require("../models/WorkOrder");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

function projectSummary(project, expenses, invoices, workOrders) {
  const projectId = String(project._id);
  const projectExpenses = expenses.filter((item) => String(item.project) === projectId);
  const projectInvoices = invoices.filter((item) => String(item.project) === projectId);
  const projectOrders = workOrders.filter((item) => String(item.project) === projectId);
  const actualCosts = projectExpenses.reduce((sum, item) => sum + toNumber(item.amount), 0)
    + projectOrders.reduce((sum, order) => sum + order.materials.reduce((cost, line) => cost + toNumber(line.quantity) * toNumber(line.unitPrice), 0), 0);
  const revenue = projectInvoices.reduce((sum, item) => sum + toNumber(item.paidAmount), 0);
  const laborHours = projectOrders.reduce((sum, item) => sum + toNumber(item.laborHours), 0);
  return {
    actualCosts,
    revenue,
    profit: revenue - actualCosts,
    laborHours,
    profitabilityPercent: revenue > 0 ? (revenue - actualCosts) / revenue * 100 : 0,
  };
}

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.status) query.status = req.query.status;
    if (req.query.view === "active") query.status = "aktivan";
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: regex }, { location: regex }, { description: regex }];
    }
    const projects = await Project.find(query).populate("client", "name").sort({ createdAt: -1 }).limit(500);
    const ids = projects.map((project) => project._id);
    const [expenses, invoices, workOrders] = ids.length ? await Promise.all([
      Expense.find({ project: { $in: ids }, archived: false, isOwnerDraw: { $ne: true } }).select("project amount"),
      Invoice.find({ project: { $in: ids }, archived: false, status: { $nin: ["odbijen", "storniran"] } }).select("project paidAmount"),
      WorkOrder.find({ project: { $in: ids }, archived: false }).select("project laborHours materials"),
    ]) : [[], [], []];
    const items = projects.map((project) => ({ ...project.toObject(), ...projectSummary(project, expenses, invoices, workOrders) }));
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const client = await Client.findById(req.body.client);
    if (!client || client.archived) return res.status(400).json({ success: false, message: "Odaberite postojećeg, aktivnog klijenta." });
    const { archived, offers, invoices, workOrders, ...input } = req.body;
    const item = await Project.create({ ...input, archived: false });
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Project.findById(req.params.id).populate("client", "name email phone");
    if (!item) return res.status(404).json({ success: false, message: "Projekt nije pronađen." });
    const [expenses, invoices, workOrders] = await Promise.all([
      Expense.find({ project: item._id, archived: false, isOwnerDraw: { $ne: true } }).select("project amount"),
      Invoice.find({ project: item._id, archived: false, status: { $nin: ["odbijen", "storniran"] } }).select("project paidAmount"),
      WorkOrder.find({ project: item._id, archived: false }).select("project laborHours materials"),
    ]);
    res.json({ success: true, item: { ...item.toObject(), ...projectSummary(item, expenses, invoices, workOrders) } });
  } catch (error) { next(error); }
});

router.put("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const { archived, offers, invoices, workOrders, client, ...editable } = req.body;
    if (client) {
      const clientExists = await Client.exists({ _id: client, archived: false });
      if (!clientExists) return res.status(400).json({ success: false, message: "Odaberite postojećeg, aktivnog klijenta." });
      editable.client = client;
    }
    const item = await Project.findByIdAndUpdate(req.params.id, editable, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Projekt nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Project.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Projekt nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const item = await Project.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Projekt nije pronađen." });
    await Promise.all([
      Invoice.updateMany({ project: item.id }, { $set: { project: null } }),
      WorkOrder.updateMany({ project: item.id }, { $set: { project: null } }),
    ]);
    await Project.findByIdAndDelete(item.id);
    res.json({ success: true, message: "Projekt je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
