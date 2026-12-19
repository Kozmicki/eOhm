const express = require("express");
const Offer = require("../models/Offer");
const WorkOrder = require("../models/WorkOrder");
const Project = require("../models/Project");
const BusinessSettings = require("../models/BusinessSettings");
const { requireAuth } = require("../middleware/auth");
const { nextNumber } = require("../services/numberingService");
const { calculateOffer } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    const items = await Offer.find(query).populate("client", "name email phone").sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const settings = await BusinessSettings.findOne();
    const taxRate = String(settings?.vatRate?.toString ? settings.vatRate.toString() : settings?.vatRate || 25);
    const totals = calculateOffer(req.body.items || [], req.body.taxRate || taxRate);
    const snapshot = {
      taxStatus: settings?.taxStatus,
      items: totals.items.map((item) => ({ name: item.name, description: item.description, unit: item.unit, unitPrice: item.unitPrice })),
    };
    const offer = await Offer.create({
      ...req.body,
      number: await nextNumber("PON", "Offer"),
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      taxRate: req.body.taxRate || taxRate,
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
    if (["prihvaćena", "odbijena", "stornirana"].includes(current.status) && req.body.status === undefined) {
      return res.status(409).json({ success: false, message: "Arhivirani status ponude nije moguće uređivati." });
    }
    const totals = calculateOffer(req.body.items || current.items, req.body.taxRate || current.taxRate);
    const item = await Offer.findByIdAndUpdate(req.params.id, { ...req.body, ...totals }, { new: true, runValidators: true });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const allowed = ["nacrt", "poslana", "prihvaćena", "odbijena", "istekla", "stornirana"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Neispravan status." });
    const item = await Offer.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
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
    const workOrder = await WorkOrder.create({
      number: await nextNumber("RN", "WorkOrder"),
      client: offer.client,
      offer: offer.id,
      project: offer.project,
      location: req.body.location || "",
      description: offer.description,
      status: "novi",
    });
    offer.convertedWorkOrder = workOrder.id;
    await offer.save();
    if (offer.project) await Project.findByIdAndUpdate(offer.project, { $addToSet: { workOrders: workOrder.id } });
    res.status(201).json({ success: true, item: workOrder });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Offer.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
