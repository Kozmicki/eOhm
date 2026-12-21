const express = require("express");
const Supplier = require("../models/Supplier");
const Material = require("../models/Material");
const Expense = require("../models/Expense");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: regex }, { email: regex }, { oib: regex }, { contact: regex }];
    }
    const items = await Supplier.find(query).sort({ name: 1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.create(req.body);
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id/history", async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    const [materials, expenses] = await Promise.all([
      Material.find({ supplier: supplier.id }).select("name code purchasePrice quantity unit"),
      Expense.find({ supplier: supplier.id }).select("description amount date category").sort({ date: -1 }),
    ]);
    res.json({ success: true, supplier, history: { materials, expenses } });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Supplier.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const deleted = await Supplier.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, message: "Dobavljač je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
