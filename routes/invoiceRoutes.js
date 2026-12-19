const express = require("express");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Project = require("../models/Project");
const { requireAuth } = require("../middleware/auth");
const { nextNumber } = require("../services/numberingService");
const { calculateOffer, toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    const items = await Invoice.find(query).populate("client", "name").sort({ issueDate: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const totals = calculateOffer(req.body.items || [], req.body.taxRate || 25);
    const item = await Invoice.create({
      ...req.body,
      number: await nextNumber("RAC", "Invoice"),
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      items: totals.items,
      snapshot: { items: totals.items.map((entry) => ({ name: entry.name, description: entry.description, unit: entry.unit, unitPrice: entry.unitPrice })) },
    });
    if (item.project) await Project.findByIdAndUpdate(item.project, { $addToSet: { invoices: item.id } });
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id).populate("client").populate("offer").populate("workOrder").populate("project");
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    const payments = await Payment.find({ invoice: item.id }).sort({ date: -1 });
    res.json({ success: true, item, payments });
  } catch (error) { next(error); }
});

router.put("/:id", async (req, res, next) => {
  try {
    const totals = req.body.items ? calculateOffer(req.body.items, req.body.taxRate || 25) : null;
    const item = await Invoice.findByIdAndUpdate(req.params.id, totals ? { ...req.body, ...totals } : req.body, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/payments", async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    if (invoice.status === "storniran") return res.status(409).json({ success: false, message: "Stornirani račun nije moguće platiti." });
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: "Iznos mora biti veći od nule." });
    const total = toNumber(invoice.total);
    const paid = toNumber(invoice.paidAmount);
    if (paid + amount > total + 0.001) return res.status(409).json({ success: false, message: "Ukupna uplata prelazi iznos računa." });
    await Payment.create({ invoice: invoice.id, amount: String(amount), date: req.body.date || new Date(), method: req.body.method || invoice.paymentMethod, reference: req.body.reference || "", notes: req.body.notes || "" });
    const newPaid = paid + amount;
    invoice.paidAmount = String(newPaid);
    invoice.status = newPaid >= total ? "plaćen" : "djelomično plaćen";
    await invoice.save();
    res.status(201).json({ success: true, item: invoice });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const allowed = ["nacrt", "izdan", "djelomično plaćen", "plaćen", "dospio", "storniran"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Neispravan status." });
    const item = await Invoice.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
