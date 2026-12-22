const express = require("express");
const Supplier = require("../models/Supplier");
const Material = require("../models/Material");
const Expense = require("../models/Expense");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function normalizeSupplier(body) {
  const update = { ...body };
  for (const field of ["iban", "swift"]) {
    if (typeof update[field] === "string") {
      update[field] = update[field].replace(/\s+/g, "").toUpperCase();
    }
  }
  for (const field of ["email", "website"]) {
    if (typeof update[field] === "string") update[field] = update[field].trim();
  }
  if (update.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(update.email)) {
    throw Object.assign(new Error("E-mail dobavljača nije valjan."), { status: 400 });
  }
  if (update.iban && !/^[A-Z]{2}[A-Z0-9]{13,31}$/.test(update.iban)) {
    throw Object.assign(new Error("IBAN dobavljača nije valjan."), { status: 400 });
  }
  if (update.swift && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(update.swift)) {
    throw Object.assign(new Error("SWIFT/BIC dobavljača nije valjan."), { status: 400 });
  }
  return update;
}

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { name: regex }, { email: regex }, { oib: regex }, { contact: regex },
        { phone: regex }, { iban: regex }, { bank: regex }, { city: regex },
      ];
    }
    const items = await Supplier.find(query).sort({ name: 1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.create(normalizeSupplier(req.body));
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
    const item = await Supplier.findByIdAndUpdate(req.params.id, normalizeSupplier(req.body), { returnDocument: "after", runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Supplier.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const referenced = await Promise.all([
      Material.exists({ supplier: req.params.id }),
      Expense.exists({ supplier: req.params.id }),
    ]);
    if (referenced.some(Boolean)) {
      return res.status(409).json({ success: false, message: "Dobavljač se ne može trajno obrisati jer ima povezane materijale ili troškove. Možete ga arhivirati." });
    }
    const deleted = await Supplier.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Dobavljač nije pronađen." });
    res.json({ success: true, message: "Dobavljač je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
