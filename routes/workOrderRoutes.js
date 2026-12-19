const express = require("express");
const WorkOrder = require("../models/WorkOrder");
const User = require("../models/User");
const Project = require("../models/Project");
const Material = require("../models/Material");
const Invoice = require("../models/Invoice");
const Offer = require("../models/Offer");
const Document = require("../models/Document");
const { requireAuth, requireRole } = require("../middleware/auth");
const { createWithAvailableNumber } = require("../services/numberingService");
const mongoose = require("mongoose");
const { withTransactionFallback } = require("../services/transactionService");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.view === "completed") query.status = { $in: ["završen", "predan klijentu"] };
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ number: regex }, { location: regex }, { description: regex }];
    }
    const items = await WorkOrder.find(query).populate("client", "name").populate("offer", "number").sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.get("/assignees", async (req, res, next) => {
  try {
    const items = await User.find({ active: true }).select("name role").sort({ name: 1 });
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const { number, materials, status, archived, ...input } = req.body;
    const item = await createWithAvailableNumber("RN", WorkOrder, { ...input, status: "novi" });
    if (item.project) await Project.findByIdAndUpdate(item.project, { $addToSet: { workOrders: item.id } });
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await WorkOrder.findById(req.params.id).populate("client").populate("offer").populate("assignedWorkers", "name email").populate("materials.material");
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", async (req, res, next) => {
  try {
    const {
      number, materials, status, archived, offer, client, project,
      ...editable
    } = req.body;
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, editable, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const allowed = ["novi", "planiran", "u tijeku", "na čekanju", "završen", "predan klijentu"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ success: false, message: "Neispravan status." });
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/materials", async (req, res, next) => {
  try {
    const workOrder = await WorkOrder.findById(req.params.id);
    if (!workOrder) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    const material = await Material.findById(req.body.material);
    if (!material) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    const quantity = String(req.body.quantity ?? "");
    if (!/^\d+(?:\.\d{1,4})?$/.test(quantity) || Number(quantity) <= 0) return res.status(400).json({ success: false, message: "Količina mora biti veća od nule." });
    const amount = new mongoose.Types.Decimal128(quantity);
    const movementId = new mongoose.Types.ObjectId();
    const movement = {
      _id: movementId,
      type: "izlaz",
      quantity,
      unitPrice: material.salePrice,
      reason: `Radni nalog ${workOrder.number}`,
      referenceType: "WorkOrder",
      referenceId: workOrder.id,
    };
    const line = { material: material.id, name: material.name, quantity, unit: material.unit, unitPrice: material.salePrice };
    let stockConsumed = false;
    const consume = async (session) => {
      const options = { new: true, runValidators: true, ...(session ? { session } : {}) };
      const updatedMaterial = await Material.findOneAndUpdate(
        { _id: material.id, archived: false, quantity: { $gte: amount } },
        { $inc: { quantity: new mongoose.Types.Decimal128(`-${quantity}`) }, $push: { movements: movement } },
        options
      );
      if (!updatedMaterial) throw Object.assign(new Error("Nema dovoljne količine na skladištu."), { status: 409 });
      stockConsumed = true;
      const updatedWorkOrder = await WorkOrder.findByIdAndUpdate(
        workOrder.id,
        { $push: { materials: line } },
        options
      );
      if (!updatedWorkOrder) throw Object.assign(new Error("Radni nalog više nije dostupan."), { status: 404 });
      return updatedWorkOrder;
    };
    const updatedWorkOrder = await withTransactionFallback(
      consume,
      async () => {
        stockConsumed = false;
        try {
          await consume(null);
        } catch (error) {
          if (stockConsumed) {
            await Material.findOneAndUpdate(
              { _id: material.id },
              { $inc: { quantity: amount }, $pull: { movements: { _id: movementId } } }
            );
          }
          throw error;
        }
        return WorkOrder.findById(workOrder.id).populate("materials.material");
      }
    );
    res.json({ success: true, item: updatedWorkOrder });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await WorkOrder.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    const [invoice, offer, document, project, movement] = await Promise.all([
      Invoice.exists({ workOrder: item.id }),
      Offer.exists({ convertedWorkOrder: item.id }),
      Document.exists({ workOrder: item.id }),
      Project.exists({ workOrders: item.id }),
      Material.exists({ movements: { $elemMatch: { referenceType: "WorkOrder", referenceId: item._id } } }),
    ]);
    if (item.archived || item.status !== "novi" || item.project || item.offer || item.materials.length ||
        Number(item.laborHours.toString()) !== 0 || item.actualStart || item.actualEnd ||
        item.photosBefore.length || item.photosAfter.length || invoice || offer || document || project || movement) {
      return res.status(409).json({ success: false, message: "Trajno se može obrisati samo novi, nepovezani nalog bez evidentiranih radova i materijala. Ostale naloge arhivirajte." });
    }
    const deleted = await WorkOrder.findOneAndDelete({
      _id: item.id, archived: false, status: "novi", project: null, offer: null,
      "materials.0": { $exists: false }, laborHours: mongoose.Types.Decimal128.fromString("0"),
      actualStart: null, actualEnd: null, "photosBefore.0": { $exists: false }, "photosAfter.0": { $exists: false },
    });
    if (!deleted) return res.status(409).json({ success: false, message: "Nalog se promijenio i nije obrisan. Osvježite prikaz." });
    res.json({ success: true, message: "Nalog je trajno obrisan." });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", async (req, res, next) => {
  try {
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
