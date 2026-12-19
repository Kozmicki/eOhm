const express = require("express");
const Offer = require("../models/Offer");
const WorkOrder = require("../models/WorkOrder");
const Project = require("../models/Project");
const BusinessSettings = require("../models/BusinessSettings");
const Client = require("../models/Client");
const Invoice = require("../models/Invoice");
const { requireAuth, requireRole } = require("../middleware/auth");
const { nextNumber, createWithAvailableNumber } = require("../services/numberingService");
const { calculateOffer } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.view === "open") query.status = { $in: ["nacrt", "poslana"] };
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ number: regex }, { description: regex }];
    }
    const items = await Offer.find(query).populate("client", "name email phone").sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.items) || req.body.items.length === 0) {
      return res.status(400).json({ success: false, message: "Ponuda mora sadržavati barem jednu stavku." });
    }
    const [settings, client] = await Promise.all([
      BusinessSettings.findOne(),
      Client.findById(req.body.client),
    ]);
    if (!client || client.archived) return res.status(400).json({ success: false, message: "Odaberite postojećeg, aktivnog klijenta." });
    const taxRate = settings?.taxStatus === "u sustavu PDV-a"
      ? String(settings.vatRate?.toString ? settings.vatRate.toString() : settings.vatRate || 25)
      : "0";
    const totals = calculateOffer(req.body.items, taxRate);
    const { number, status, archived, convertedWorkOrder, snapshot: ignoredSnapshot, taxRate: ignoredTaxRate, ...input } = req.body;
    const snapshot = {
      taxStatus: settings?.taxStatus,
      client: client.toObject(),
      business: settings?.toObject(),
      items: totals.items.map((item) => ({ name: item.name, description: item.description, unit: item.unit, category: item.category, unitPrice: item.unitPrice })),
    };
    const offer = await Offer.create({
      ...input,
      number: await nextNumber("PON", "Offer"),
      status: "nacrt",
      archived: false,
      convertedWorkOrder: null,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      taxRate,
      items: totals.items,
      snapshot,
    });
    if (offer.project) await Project.findByIdAndUpdate(offer.project, { $addToSet: { offers: offer.id } });
    res.status(201).json({ success: true, item: offer });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Offer.findById(req.params.id).populate("client").populate("project");
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", async (req, res, next) => {
  try {
    const current = await Offer.findById(req.params.id);
    if (!current) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    if (current.status !== "nacrt") return res.status(409).json({ success: false, message: "Moguće je uređivati samo ponude u nacrtu." });
    const totals = calculateOffer(req.body.items || current.items, current.taxRate);
    const { taxRate, number, snapshot, status, convertedWorkOrder, ...editable } = req.body;
    const item = await Offer.findByIdAndUpdate(req.params.id, { ...editable, ...totals }, { new: true, runValidators: true });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const transitions = { nacrt: ["poslana"], poslana: ["prihvaćena", "odbijena", "istekla"], prihvaćena: ["stornirana"] };
    const item = await Offer.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    if (!transitions[item.status]?.includes(req.body.status)) return res.status(409).json({ success: false, message: "Nije dopušten prijelaz u traženi status." });
    item.status = req.body.status;
    await item.save();
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/copy", async (req, res, next) => {
  try {
    const original = await Offer.findById(req.params.id);
    if (!original) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    const data = original.toObject();
    delete data._id;
    delete data.createdAt;
    delete data.updatedAt;
    data.number = await nextNumber("PON", "Offer");
    data.status = "nacrt";
    data.convertedWorkOrder = null;
    const copy = await Offer.create(data);
    res.status(201).json({ success: true, item: copy });
  } catch (error) { next(error); }
});

router.post("/:id/convert", async (req, res, next) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    if (offer.status !== "prihvaćena") return res.status(409).json({ success: false, message: "Ponuda mora imati status prihvaćena." });
    if (offer.convertedWorkOrder) return res.status(409).json({ success: false, message: "Ponuda je već pretvorena u radni nalog." });
    const workOrder = await createWithAvailableNumber("RN", WorkOrder, {
      client: offer.client,
      offer: offer.id,
      project: offer.project,
      location: req.body.location || "",
      description: offer.description,
      items: offer.items.map((item) => ({
        service: item.service || null,
        name: item.name,
        description: item.description,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent,
        lineTotal: item.lineTotal,
        category: item.category,
      })),
      subtotal: offer.subtotal,
      taxRate: offer.taxRate,
      taxAmount: offer.taxAmount,
      total: offer.total,
      status: "novi",
    });
    offer.convertedWorkOrder = workOrder.id;
    await offer.save();
    if (offer.project) await Project.findByIdAndUpdate(offer.project, { $addToSet: { workOrders: workOrder.id } });
    res.status(201).json({ success: true, item: workOrder });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    await Promise.all([
      WorkOrder.updateMany({ offer: offer.id }, { $set: { offer: null } }),
      Invoice.updateMany({ offer: offer.id }, { $set: { offer: null } }),
      Project.updateMany({ offers: offer.id }, { $pull: { offers: offer.id } }),
    ]);
    await Offer.findByIdAndDelete(offer.id);
    res.json({ success: true, message: "Ponuda je trajno obrisana." });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Offer.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", async (req, res, next) => {
  try {
    const item = await Offer.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
