const express = require("express");
const path = require("path");
const fs = require("fs");
const Document = require("../models/Document");
const { requireAuth, requireRole } = require("../middleware/auth");
const { upload, verifyFileSignature } = require("../middleware/upload");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = req.query.archived !== undefined ? { archived: req.query.archived === "true" } : {};
    const items = await Document.find(query).populate("client", "name").populate("workOrder", "number").sort({ createdAt: -1 });
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Datoteka je obavezna." });
    verifyFileSignature(req.file);
    const item = await Document.create({
      name: req.body.name || req.file.originalname,
      type: req.body.type || "ostalo",
      client: req.body.client || null,
      project: req.body.project || null,
      workOrder: req.body.workOrder || null,
      filePath: path.relative(path.join(__dirname, ".."), req.file.path).replace(/\\/g, "/"),
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id/download", async (req, res, next) => {
  try {
    const item = await Document.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Dokument nije pronađen." });
    const filePath = path.join(__dirname, "..", item.filePath);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, message: "Datoteka više nije dostupna." });
    res.download(filePath, item.name);
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Document.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Dokument nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const item = await Document.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Dokument nije pronađen." });
    if (item.filePath) {
      const filePath = path.join(__dirname, "..", item.filePath);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    await Document.findByIdAndDelete(item.id);
    res.json({ success: true, message: "Dokument je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
