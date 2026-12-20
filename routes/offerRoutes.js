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
const StockAllocation = require("../models/StockAllocation");
const { stockTransaction, prepareMaterialItems, requestedMaterials, checkMaterialAvailability, syncAllocation, createAllocation, releaseIfUnused } = require("../services/stockAllocationService");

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
    const number = await nextNumber("PON", "Offer");
    const { number: ignoredNumber, status, archived, convertedWorkOrder, stockAllocation, snapshot: ignoredSnapshot, taxRate: ignoredTaxRate, ...input } = req.body;
    const saveOffer = async (session) => {
      const items = session ? await prepareMaterialItems(req.body.items, session) : req.body.items;
      const totals = calculateOffer(items, taxRate);
      if (session) await checkMaterialAvailability(totals.items, session);
      const snapshot = {
        taxStatus: settings?.taxStatus,
        client: client.toObject(),
        business: settings?.toObject(),
        items: totals.items.map((item) => ({ name: item.name, description: item.description, unit: item.unit, category: item.category, unitPrice: item.unitPrice })),
      };
      const offer = new Offer({ ...input, number, status: "nacrt", archived: false, convertedWorkOrder: null, stockAllocation: null, ...totals, taxRate, snapshot });
      await offer.save(session ? { session } : {});
      if (offer.project) await Project.findByIdAndUpdate(offer.project, { $addToSet: { offers: offer.id } }, session ? { session } : {});
      return offer;
    };
    const offer = req.body.items.some((item) => item.material || item.isMaterial)
      ? await stockTransaction(saveOffer) : await saveOffer(null);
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
    const { taxRate, number, snapshot, status, convertedWorkOrder, stockAllocation, ...editable } = req.body;
    const updateOffer = async (session) => {
      const offer = await Offer.findById(req.params.id).session(session || null);
      if (!offer || offer.status !== "nacrt") throw Object.assign(new Error("Moguće je uređivati samo ponude u nacrtu."), { status: 409 });
      const source = req.body.items || offer.items;
      const items = session ? await prepareMaterialItems(source, session) : source;
      const totals = calculateOffer(items, offer.taxRate);
      if (offer.stockAllocation) {
        const allocation = await StockAllocation.findById(offer.stockAllocation).session(session);
        if (!allocation) throw Object.assign(new Error("Nedostaje evidencija zaliha ponude."), { status: 409 });
        const before = requestedMaterials(offer.items);
        const after = requestedMaterials(totals.items);
        const changed = [...new Set([...before.keys(), ...after.keys()])].some((id) => before.get(id) !== after.get(id));
        if (changed && (await Invoice.exists({ stockAllocation: allocation.id, status: { $nin: ["odbijen", "storniran"] } }).session(session)
          || await WorkOrder.exists({ stockAllocation: allocation.id }).session(session))) {
          throw Object.assign(new Error("Materijal nije moguće mijenjati dok postoji povezani račun ili radni nalog."), { status: 409 });
        }
        await syncAllocation(allocation, totals.items, session);
      } else if (session) await checkMaterialAvailability(totals.items, session);
      if (!session) {
        const updated = await Offer.findOneAndUpdate(
          { _id: offer.id, status: "nacrt", stockAllocation: null },
          { $set: { ...editable, ...totals } }, { new: true, runValidators: true }
        );
        if (!updated) throw Object.assign(new Error("Ponuda se promijenila. Osvježite i pokušajte ponovno."), { status: 409 });
        return updated;
      }
      offer.set({ ...editable, ...totals });
      await offer.save({ session });
      return offer;
    };
    const needsStock = current.stockAllocation || (req.body.items || []).some((item) => item.material || item.isMaterial);
    const item = needsStock ? await stockTransaction(updateOffer) : await updateOffer(null);
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const transitions = { nacrt: ["poslana"], poslana: ["prihvaćena", "odbijena", "istekla"], prihvaćena: ["stornirana"] };
    const current = await Offer.findById(req.params.id);
    if (!current) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    const changeStatus = async (session) => {
      const item = await Offer.findById(req.params.id).session(session || null);
      if (!item || !transitions[item.status]?.includes(req.body.status)) throw Object.assign(new Error("Nije dopušten prijelaz u traženi status."), { status: 409 });
      if (!session) {
        const updated = await Offer.findOneAndUpdate(
          { _id: item.id, status: item.status, stockAllocation: null },
          { $set: { status: req.body.status } }, { new: true, runValidators: true }
        );
        if (!updated) throw Object.assign(new Error("Ponuda se promijenila. Osvježite i pokušajte ponovno."), { status: 409 });
        return updated;
      }
      if (req.body.status === "prihvaćena" && !item.stockAllocation) {
        const allocation = await createAllocation(item.items, session);
        item.stockAllocation = allocation?._id || null;
      }
      item.status = req.body.status;
      await item.save({ session });
      await releaseIfUnused(item.stockAllocation, session);
      return item;
    };
    const needsStock = current.stockAllocation || (req.body.status === "prihvaćena" && current.items.some((entry) => entry.material));
    const item = needsStock ? await stockTransaction(changeStatus) : await changeStatus(null);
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
    const saveCopy = async (session) => {
      if (session) {
        data.items = await prepareMaterialItems(data.items, session);
        await checkMaterialAvailability(data.items, session);
        data.stockAllocation = null;
        Object.assign(data, calculateOffer(data.items, data.taxRate));
      } else {
        data.stockAllocation = null;
      }
      const copy = new Offer(data);
      await copy.save(session ? { session } : {});
      return copy;
    };
    const copy = data.items.some((item) => item.material || item.isMaterial)
      ? await stockTransaction(saveCopy) : await saveCopy(null);
    res.status(201).json({ success: true, item: copy });
  } catch (error) { next(error); }
});

router.post("/:id/convert", async (req, res, next) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    if (offer.status !== "prihvaćena") return res.status(409).json({ success: false, message: "Ponuda mora imati status prihvaćena." });
    if (offer.convertedWorkOrder) return res.status(409).json({ success: false, message: "Ponuda je već pretvorena u radni nalog." });
    const convert = async (session) => {
      const current = await Offer.findById(offer.id).session(session || null);
      if (!current || current.status !== "prihvaćena" || current.convertedWorkOrder) {
        throw Object.assign(new Error("Ponuda nije dostupna za pretvaranje u radni nalog."), { status: 409 });
      }
      if (current.stockAllocation) {
        const allocation = await StockAllocation.findOneAndUpdate(
          { _id: current.stockAllocation, released: false }, { $inc: { __v: 1 } }, { new: true, session }
        );
        if (!allocation) throw Object.assign(new Error("Materijal ponude više nije rezerviran."), { status: 409 });
      }
      const workOrder = await createWithAvailableNumber("RN", WorkOrder, {
      client: current.client,
      offer: current.id,
      project: current.project,
      location: req.body.location || "",
      description: current.description,
      items: current.items.map((item) => ({
        service: item.service || null,
        material: item.material || null,
        isMaterial: item.isMaterial,
        name: item.name,
        description: item.description,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent,
        lineTotal: item.lineTotal,
        category: item.category,
      })),
      subtotal: current.subtotal,
      taxRate: current.taxRate,
      taxAmount: current.taxAmount,
      total: current.total,
      stockAllocation: current.stockAllocation,
      status: "novi",
      }, session);
      current.convertedWorkOrder = workOrder.id;
      await current.save(session ? { session } : {});
      if (current.project) await Project.findByIdAndUpdate(current.project, { $addToSet: { workOrders: workOrder.id } }, session ? { session } : {});
      return workOrder;
    };
    const workOrder = offer.stockAllocation ? await stockTransaction(convert) : await convert(null);
    res.status(201).json({ success: true, item: workOrder });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    const removeOffer = async (session) => {
      const options = session ? { session } : {};
      const deleted = await Offer.findOneAndDelete(
        { _id: offer.id, ...(session ? {} : { stockAllocation: null }) }, options
      );
      if (!deleted) throw Object.assign(new Error("Ponuda se promijenila. Osvježite i pokušajte ponovno."), { status: 409 });
      await WorkOrder.updateMany({ offer: offer.id }, { $set: { offer: null } }, options);
      await Invoice.updateMany({ offer: offer.id }, { $set: { offer: null } }, options);
      await Project.updateMany({ offers: offer.id }, { $pull: { offers: offer.id } }, options);
      if (session) await releaseIfUnused(deleted.stockAllocation, session);
    };
    if (offer.stockAllocation) await stockTransaction(removeOffer);
    else await removeOffer(null);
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
