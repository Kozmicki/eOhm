const express = require("express");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const BusinessSettings = require("../models/BusinessSettings");
const Client = require("../models/Client");
const Offer = require("../models/Offer");
const { requireAuth, requireRole } = require("../middleware/auth");
const { createWithAvailableNumber } = require("../services/numberingService");
const { calculateOffer, toCents, fromCents, decimal } = require("../services/calculationService");
const { withTransactionFallback } = require("../services/transactionService");
const { calculatePaymentStatus } = require("../services/invoiceStatusService");
const StockAllocation = require("../models/StockAllocation");
const { stockTransaction, prepareMaterialItems, requestedMaterials, syncAllocation, createAllocation, releaseIfUnused } = require("../services/stockAllocationService");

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
      const matchingClients = await Client.find({ name: regex }).select("_id").limit(500);
      query.$or = [
        { number: regex },
        { status: regex },
        { paymentStatus: regex },
        ...(matchingClients.length ? [{ client: { $in: matchingClients.map((client) => client._id) } }] : []),
      ];
    }
    const items = await Invoice.find(query).populate("client", "name").sort({ issueDate: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    let offer = null;
    let items = req.body.items;
    if (req.body.offer) {
      offer = await Offer.findById(req.body.offer);
      if (!offer || offer.archived) {
        return res.status(400).json({ success: false, message: "Odaberite postojeću, aktivnu ponudu." });
      }
      items = offer.items;
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "Račun mora sadržavati barem jednu stavku." });
    }
    const clientId = offer?.client || req.body.client;
    const [settings, client] = await Promise.all([
      BusinessSettings.findOne(),
      Client.findById(clientId),
    ]);
    if (!client || client.archived) return res.status(400).json({ success: false, message: "Odaberite postojećeg, aktivnog klijenta." });
    const applicableTaxRate = settings?.taxStatus === "u sustavu PDV-a"
      ? String(settings.vatRate?.toString ? settings.vatRate.toString() : settings.vatRate || 25)
      : "0";
    const taxRate = applicableTaxRate;
    const {
      number, status, paymentStatus, archived, paidAmount, externalResponses,
      fiscalized, eracunReady, stockAllocation: ignoredAllocation, snapshot: ignoredSnapshot, taxRate: ignoredTaxRate,
      ...input
    } = req.body;
    const issueDate = input.issueDate || offer?.issueDate || new Date();
    let dueDate = input.dueDate || offer?.validUntil;
    if (!dueDate) {
      const fallbackIssueDate = new Date(issueDate);
      fallbackIssueDate.setDate(fallbackIssueDate.getDate() + 30);
      dueDate = fallbackIssueDate;
    }
    const saveInvoice = async (session) => {
      const currentOffer = session && offer ? await Offer.findById(offer.id).session(session) : offer;
      if (offer && (!currentOffer || currentOffer.archived || ["odbijena", "istekla", "stornirana"].includes(currentOffer.status))) {
        throw Object.assign(new Error("Povezani dokument više nije dostupan."), { status: 409 });
      }
      const sourceAllocation = currentOffer?.stockAllocation;
      let allocation = null;
      if (sourceAllocation) {
        allocation = await StockAllocation.findOneAndUpdate(
          { _id: sourceAllocation, released: false }, { $inc: { __v: 1 } }, { returnDocument: "after", session }
        );
        if (!allocation) throw Object.assign(new Error("Materijal povezanog dokumenta više nije rezerviran."), { status: 409 });
      }
      const sourceItems = currentOffer?.items || items;
      const normalized = session && !allocation ? await prepareMaterialItems(sourceItems, session) : sourceItems;
      const totals = calculateOffer(normalized, taxRate);
      if (session && !allocation) allocation = await createAllocation(totals.items, session);
      if (allocation && currentOffer && !currentOffer.stockAllocation) {
        currentOffer.stockAllocation = allocation.id;
        await currentOffer.save({ session });
      }
      const item = await createWithAvailableNumber("RAC", Invoice, {
      ...input,
      client: clientId,
      offer: offer?.id || req.body.offer || null,
      stockAllocation: allocation?._id || null,
      issueDate,
      dueDate,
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
        items: totals.items.map((entry) => ({ name: entry.name, description: entry.description, unit: entry.unit, category: entry.category, unitPrice: entry.unitPrice })),
      },
      }, session);
      return item;
    };
    const needsStock = offer || items.some((entry) => entry.material || entry.isMaterial);
    const item = needsStock ? await stockTransaction(saveInvoice) : await saveInvoice(null);
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id).populate("client").populate("offer");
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
    let offer = null;
    if (req.body.offer) {
      offer = await Offer.findById(req.body.offer);
      if (!offer || offer.archived) return res.status(400).json({ success: false, message: "Odaberite postojeću, aktivnu ponudu." });
    }
    const totals = offer?.items ? calculateOffer(offer.items, current.taxRate)
      : req.body.items ? calculateOffer(req.body.items, current.taxRate)
        : null;
    const {
      taxRate, number, snapshot, subtotal, total, taxAmount, paidAmount, status, paymentStatus, externalResponses,
      fiscalized, eracunReady, stockAllocation, ...editable
    } = req.body;
    const updatedTotal = totals?.total || current.total;
    if (toCents(updatedTotal) < toCents(current.paidAmount)) {
      return res.status(409).json({ success: false, message: "Ukupan iznos ne može biti manji od već evidentiranih uplata." });
    }
    const update = {
      ...editable,
      ...(totals || {}),
      ...(offer ? { client: offer.client, offer: offer.id } : {}),
      paymentStatus: calculatePaymentStatus(current.paidAmount, updatedTotal, editable.dueDate || current.dueDate),
    };
    const item = await Invoice.findOneAndUpdate({ _id: req.params.id, status: "nacrt", stockAllocation: null }, update, { returnDocument: "after", runValidators: true });
    if (!item) return res.status(409).json({ success: false, message: "Račun se promijenio. Osvježite i pokušajte ponovno." });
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
          { returnDocument: "after" }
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
    const current = await Invoice.findById(req.params.id);
    if (!current) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    const changeStatus = async (session) => {
    const item = await Invoice.findById(req.params.id).session(session || null);
    if (!item) throw Object.assign(new Error("Račun nije pronađen."), { status: 404 });
    if (req.body.status === "spreman_za_izdavanje" && item.status === "nacrt") {
      item.status = "spreman_za_izdavanje";
    } else if (req.body.status === "nacrt" && item.status === "spreman_za_izdavanje" && item.externalResponses.length === 0) {
      item.status = "nacrt";
    } else if (req.body.status === "storniran" && ["nacrt", "spreman_za_izdavanje"].includes(item.status) && toCents(item.paidAmount) === 0n && item.externalResponses.length === 0) {
      item.status = "storniran";
    } else {
      throw Object.assign(new Error("Nije dopušten prijelaz u traženi status."), { status: 409 });
    }
    if (!session) {
      const updated = await Invoice.findOneAndUpdate(
        { _id: item.id, status: current.status, stockAllocation: null },
        { $set: { status: item.status } }, { returnDocument: "after", runValidators: true }
      );
      if (!updated) throw Object.assign(new Error("Račun se promijenio. Osvježite i pokušajte ponovno."), { status: 409 });
      return updated;
    }
    await item.save({ session });
    await releaseIfUnused(item.stockAllocation, session);
    return item;
    };
    const item = current.stockAllocation ? await stockTransaction(changeStatus) : await changeStatus(null);
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    const removeInvoice = async (session) => {
      const options = session ? { session } : {};
      const deleted = await Invoice.findOneAndDelete(
        { _id: item.id, ...(session ? {} : { stockAllocation: null }) }, options
      );
      if (!deleted) throw Object.assign(new Error("Račun se promijenio. Osvježite i pokušajte ponovno."), { status: 409 });
      await Payment.deleteMany({ invoice: item.id }, options);
      if (session) await releaseIfUnused(deleted.stockAllocation, session);
    };
    if (item.stockAllocation) await stockTransaction(removeInvoice);
    else await removeInvoice(null);
    res.json({ success: true, message: "Nacrt je trajno obrisan." });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", async (req, res, next) => {
  try {
    const item = await Invoice.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
