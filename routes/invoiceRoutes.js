const express = require("express");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const Project = require("../models/Project");
const BusinessSettings = require("../models/BusinessSettings");
const Client = require("../models/Client");
const { requireAuth, requireRole } = require("../middleware/auth");
const { createWithAvailableNumber } = require("../services/numberingService");
const { calculateOffer, toCents, fromCents, decimal } = require("../services/calculationService");
const { withTransactionFallback } = require("../services/transactionService");
const { calculatePaymentStatus } = require("../services/invoiceStatusService");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.view === "unpaid") {
      query.status = { $nin: ["odbijen", "storniran"] };
      query.paymentStatus = { $in: ["neplaćen", "djelomično plaćen", "dospio"] };
    }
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
    const {
      number, status, paymentStatus, archived, paidAmount, externalResponses,
      fiscalized, eracunReady, snapshot: ignoredSnapshot, taxRate: ignoredTaxRate,
      ...input
    } = req.body;
    const item = await createWithAvailableNumber("RAC", Invoice, {
      ...input,
      status: "nacrt",
      paymentStatus: calculatePaymentStatus("0", totals.total, input.dueDate),
      archived: false,
      paidAmount: "0",
      externalResponses: [],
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
    const {
      taxRate, number, snapshot, subtotal, total, taxAmount, paidAmount, status, paymentStatus, externalResponses,
      fiscalized, eracunReady, ...editable
    } = req.body;
    const updatedTotal = totals?.total || current.total;
    if (toCents(updatedTotal) < toCents(current.paidAmount)) {
      return res.status(409).json({ success: false, message: "Ukupan iznos ne može biti manji od već evidentiranih uplata." });
    }
    const update = {
      ...editable,
      ...(totals || {}),
      paymentStatus: calculatePaymentStatus(current.paidAmount, updatedTotal, editable.dueDate || current.dueDate),
    };
    const item = await Invoice.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/payments", async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    if (["odbijen", "storniran"].includes(invoice.status) || invoice.paymentStatus === "plaćen") {
      return res.status(409).json({ success: false, message: "Uplata nije dopuštena za ovaj status računa." });
    }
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
      if (!current || ["odbijen", "storniran"].includes(current.status)) throw Object.assign(new Error("Račun više nije dostupan za uplatu."), { status: 409 });
      const paid = toCents(current.paidAmount);
      const total = toCents(current.total);
      if (paid + amountCents > total) throw Object.assign(new Error("Ukupna uplata prelazi iznos računa."), { status: 409 });
      const [created] = await Payment.create([payment], session ? { session } : {});
      current.paidAmount = decimal(fromCents(paid + amountCents));
      current.paymentStatus = calculatePaymentStatus(fromCents(paid + amountCents), current.total, current.dueDate);
      await current.save(session ? { session } : {});
      return { invoice: current, payment: created };
    };
    const result = await withTransactionFallback(
      (session) => savePayment(session),
      async () => {
        const current = await Invoice.findById(req.params.id);
        if (!current || ["odbijen", "storniran"].includes(current.status)) {
          throw Object.assign(new Error("Račun više nije dostupan za uplatu."), { status: 409 });
        }
        const paid = toCents(current.paidAmount);
        const total = toCents(current.total);
        if (paid + amountCents > total) throw Object.assign(new Error("Ukupna uplata prelazi iznos računa."), { status: 409 });
        const updated = await Invoice.findOneAndUpdate(
          { _id: current.id, status: { $nin: ["odbijen", "storniran"] }, paidAmount: { $lte: decimal(fromCents(total - amountCents)) } },
          {
            $inc: { paidAmount: decimal(fromCents(amountCents)) },
            $set: {
              paymentStatus: calculatePaymentStatus(fromCents(paid + amountCents), current.total, current.dueDate),
            },
          },
          { new: true }
        );
        if (!updated) throw Object.assign(new Error("Uplata prelazi preostali iznos računa."), { status: 409 });
        try {
          const created = await Payment.create(payment);
          const latest = await Invoice.findById(current.id);
          latest.paymentStatus = calculatePaymentStatus(latest.paidAmount, latest.total, latest.dueDate);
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
    if (req.body.status === "spreman_za_izdavanje" && item.status === "nacrt") {
      item.status = "spreman_za_izdavanje";
    } else if (req.body.status === "nacrt" && item.status === "spreman_za_izdavanje" && item.externalResponses.length === 0) {
      item.status = "nacrt";
    } else if (req.body.status === "storniran" && ["nacrt", "spreman_za_izdavanje"].includes(item.status) && toCents(item.paidAmount) === 0n && item.externalResponses.length === 0) {
      item.status = "storniran";
    } else {
      return res.status(409).json({ success: false, message: "Nije dopušten prijelaz u traženi status." });
    }
    await item.save();
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    const [payment, project] = await Promise.all([
      Payment.exists({ invoice: item.id }),
      Project.exists({ invoices: item.id }),
    ]);
    if (item.archived || item.status !== "nacrt" || toCents(item.paidAmount) !== 0n ||
        item.externalResponses.length || item.project || item.offer || item.workOrder || payment || project) {
      return res.status(409).json({ success: false, message: "Trajno se može obrisati samo nepovezani nacrt bez uplata i odgovora servisa. Ostale račune arhivirajte." });
    }
    const deleted = await Invoice.findOneAndDelete({
      _id: item.id, archived: false, status: "nacrt", paidAmount: decimal("0"),
      "externalResponses.0": { $exists: false }, project: null, offer: null, workOrder: null,
    });
    if (!deleted) return res.status(409).json({ success: false, message: "Račun se promijenio i nije obrisan. Osvježite prikaz." });
    res.json({ success: true, message: "Nacrt je trajno obrisan." });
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
