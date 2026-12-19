const express = require("express");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Project = require("../models/Project");
const BusinessSettings = require("../models/BusinessSettings");
const Client = require("../models/Client");
const { requireAuth, requireRole } = require("../middleware/auth");
const { nextNumber } = require("../services/numberingService");
const { calculateOffer, toCents, fromCents, decimal } = require("../services/calculationService");
const { withTransactionFallback } = require("../services/transactionService");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ number: regex }, { status: regex }];
    }
    const items = await Invoice.find(query).populate("client", "name").sort({ issueDate: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.items) || req.body.items.length === 0) {
      return res.status(400).json({ success: false, message: "Račun mora sadržavati barem jednu stavku." });
    }
    const [settings, client] = await Promise.all([
      BusinessSettings.findOne(),
      Client.findById(req.body.client),
    ]);
    if (!client || client.archived) return res.status(400).json({ success: false, message: "Odaberite postojećeg, aktivnog klijenta." });
    const applicableTaxRate = settings?.taxStatus === "u sustavu PDV-a"
      ? String(settings.vatRate?.toString ? settings.vatRate.toString() : settings.vatRate || 25)
      : "0";
    const taxRate = applicableTaxRate;
    const totals = calculateOffer(req.body.items, taxRate);
    const { number, status, archived, paidAmount, fiscalized, eracunReady, snapshot: ignoredSnapshot, taxRate: ignoredTaxRate, ...input } = req.body;
    const item = await Invoice.create({
      ...input,
      number: await nextNumber("RAC", "Invoice"),
      status: "nacrt",
      archived: false,
      paidAmount: "0",
      fiscalized: false,
      eracunReady: false,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      items: totals.items,
      taxRate,
      snapshot: {
        taxStatus: settings?.taxStatus || "nije u sustavu PDV-a",
        client: client.toObject(),
        business: settings?.toObject(),
        items: totals.items.map((entry) => ({ name: entry.name, description: entry.description, unit: entry.unit, unitPrice: entry.unitPrice })),
      },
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
    const current = await Invoice.findById(req.params.id);
    if (!current) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    if (current.status !== "nacrt") return res.status(409).json({ success: false, message: "Moguće je uređivati samo račune u nacrtu." });
    const totals = req.body.items ? calculateOffer(req.body.items, current.taxRate) : null;
    const { taxRate, number, snapshot, paidAmount, status, fiscalized, eracunReady, ...editable } = req.body;
    const item = await Invoice.findByIdAndUpdate(req.params.id, totals ? { ...editable, ...totals } : editable, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/payments", async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    if (!["izdan", "djelomično plaćen", "dospio"].includes(invoice.status)) return res.status(409).json({ success: false, message: "Uplatu je moguće evidentirati samo za izdan račun." });
    const amountCents = toCents(req.body.amount);
    if (amountCents <= 0n) return res.status(400).json({ success: false, message: "Iznos mora biti veći od nule." });
    const payment = {
      invoice: invoice.id,
      amount: decimal(fromCents(amountCents)),
      date: req.body.date || new Date(),
      method: req.body.method || invoice.paymentMethod,
      reference: req.body.reference || "",
      notes: req.body.notes || "",
    };
    const savePayment = async (session) => {
      const current = await Invoice.findById(req.params.id).session(session || null);
      if (!current || current.status === "storniran") throw Object.assign(new Error("Račun više nije dostupan za uplatu."), { status: 409 });
      const paid = toCents(current.paidAmount);
      const total = toCents(current.total);
      if (paid + amountCents > total) throw Object.assign(new Error("Ukupna uplata prelazi iznos računa."), { status: 409 });
      const [created] = await Payment.create([payment], session ? { session } : {});
      current.paidAmount = decimal(fromCents(paid + amountCents));
      current.status = paid + amountCents === total ? "plaćen" : "djelomično plaćen";
      await current.save(session ? { session } : {});
      return { invoice: current, payment: created };
    };
    const result = await withTransactionFallback(
      (session) => savePayment(session),
      async () => {
        const current = await Invoice.findById(req.params.id);
        const paid = toCents(current.paidAmount);
        const total = toCents(current.total);
        if (paid + amountCents > total) throw Object.assign(new Error("Ukupna uplata prelazi iznos računa."), { status: 409 });
        const updated = await Invoice.findOneAndUpdate(
          { _id: current.id, status: { $ne: "storniran" }, paidAmount: { $lte: decimal(fromCents(total - amountCents)) } },
          {
            $inc: { paidAmount: decimal(fromCents(amountCents)) },
            $set: { status: paid + amountCents === total ? "plaćen" : "djelomično plaćen" },
          },
          { new: true }
        );
        if (!updated) throw Object.assign(new Error("Uplata prelazi preostali iznos računa."), { status: 409 });
        try {
          const created = await Payment.create(payment);
          const latest = await Invoice.findById(current.id);
          if (toCents(latest.paidAmount) >= toCents(latest.total)) latest.status = "plaćen";
          else latest.status = "djelomično plaćen";
          await latest.save();
          return { invoice: latest, payment: created };
        } catch (error) {
          await Invoice.findByIdAndUpdate(current.id, { $inc: { paidAmount: decimal(fromCents(-amountCents)) } });
          throw error;
        }
      }
    );
    res.status(201).json({ success: true, item: result.invoice, payment: result.payment });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    if (req.body.status === "izdan" && item.status === "nacrt") {
      item.status = "izdan";
    } else if (req.body.status === "storniran" && ["nacrt", "izdan", "dospio"].includes(item.status) && Number(item.paidAmount.toString()) === 0) {
      item.status = "storniran";
    } else {
      return res.status(409).json({ success: false, message: "Nije dopušten prijelaz u traženi status." });
    }
    await item.save();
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

router.patch("/:id/archive", async (req, res, next) => {
  try {
    const item = await Invoice.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
