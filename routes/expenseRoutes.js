const express = require("express");
const fs = require("fs");
const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const { requireAuth, requireRole } = require("../middleware/auth");
const { upload, verifyFileSignature } = require("../middleware/upload");
const { getStoredFilePath, resolveStoredFilePath } = require("../utils/storage");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

function normalizeExpenseRelations(body) {
  const update = { ...body };
  for (const field of ["supplier", "project"]) {
    if (update[field] === undefined || update[field] === null || update[field] === "") {
      update[field] = null;
      continue;
    }
    const value = typeof update[field] === "object" && update[field]._id
      ? update[field]._id
      : update[field];
    if (!mongoose.isValidObjectId(String(value))) {
      const error = new Error(field === "supplier"
        ? "Odabrani dobavljač nije valjan."
        : "Odabrani projekt nije valjan.");
      error.status = 400;
      throw error;
    }
    update[field] = String(value);
  }
  if (update.isOwnerDraw !== undefined) {
    update.isOwnerDraw = update.isOwnerDraw === true || update.isOwnerDraw === "true";
  }
  return update;
}

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.category) query.category = req.query.category;
    if (req.query.from || req.query.to) {
      query.date = {};
      if (req.query.from) query.date.$gte = new Date(req.query.from);
      if (req.query.to) query.date.$lte = new Date(req.query.to);
    }
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ description: regex }, { category: regex }];
    }
    const items = await Expense.find(query).populate("supplier", "name").populate("project", "name").sort({ date: -1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", upload.single("attachment"), async (req, res, next) => {
  try {
    if (req.file && req.file.mimetype !== "application/pdf") {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Prilog troška mora biti PDF." });
    }
    if (req.file) verifyFileSignature(req.file);
    const item = await Expense.create({
      ...normalizeExpenseRelations(req.body),
      invoiceDocument: req.file ? getStoredFilePath(req.file.path) : "",
    });
    res.status(201).json({ success: true, item });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    next(error);
  }
});

router.get("/:id/attachment", async (req, res, next) => {
  try {
    const item = await Expense.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Trošak nije pronađen." });
    if (!item.invoiceDocument) return res.status(404).json({ success: false, message: "Trošak nema PDF prilog." });
    const file = resolveStoredFilePath(item.invoiceDocument);
    if (!fs.existsSync(file)) return res.status(404).json({ success: false, message: "PDF prilog nije dostupan." });
    res.download(file, `${item.id}-prilog.pdf`);
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Expense.findById(req.params.id).populate("supplier", "name").populate("project", "name");
    if (!item) return res.status(404).json({ success: false, message: "Trošak nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", async (req, res, next) => {
  try {
    const update = normalizeExpenseRelations(req.body);
    delete update.attachment;
    const item = await Expense.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Trošak nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", async (req, res, next) => {
  try {
    const item = await Expense.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Trošak nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const deleted = await Expense.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Trošak nije pronađen." });
    res.json({ success: true, message: "Trošak je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
