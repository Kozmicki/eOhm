const express = require("express");
const WorkOrder = require("../models/WorkOrder");
const Project = require("../models/Project");
const Material = require("../models/Material");
const { requireAuth } = require("../middleware/auth");
const { nextNumber } = require("../services/numberingService");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.client) query.client = req.query.client;
    if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
    const items = await WorkOrder.find(query).populate("client", "name").populate("offer", "number").sort({ createdAt: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const item = await WorkOrder.create({ ...req.body, number: await nextNumber("RN", "WorkOrder") });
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
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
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
    const quantity = Number(req.body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ success: false, message: "Količina mora biti veća od nule." });
    const available = Number(material.quantity.toString());
    if (quantity > available) return res.status(409).json({ success: false, message: "Nema dovoljne količine na skladištu." });
    workOrder.materials.push({
      material: material.id,
      name: material.name,
      quantity: String(quantity),
      unit: material.unit,
      unitPrice: material.salePrice,
    });
    await workOrder.save();
    material.quantity = String(available - quantity);
    material.movements.push({ type: "izlaz", quantity: String(quantity), unitPrice: material.salePrice, reason: `Radni nalog ${workOrder.number}`, referenceType: "WorkOrder", referenceId: workOrder.id });
    await material.save();
    res.json({ success: true, item: workOrder });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await WorkOrder.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
