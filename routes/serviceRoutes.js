const express = require("express");
const { z } = require("zod");
const Service = require("../models/Service");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.active !== undefined) query.active = req.query.active === "true";
    if (req.query.category) query.category = req.query.category;
    if (req.query.search) query.$text = { $search: String(req.query.search) };
    const items = await Service.find(query).sort({ category: 1, name: 1 }).limit(1000);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.create(req.body);
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/import", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const schema = z.array(z.object({
      name: z.string().trim().min(1).max(200),
      category: z.string().trim().min(1).max(100),
      description: z.string().optional().default(""),
      unit: z.enum(["komad", "metar", "kvadratni metar", "sat", "komplet", "paušal"]),
      laborPrice: z.union([z.string(), z.number()]),
      materialPrice: z.union([z.string(), z.number()]).optional().default("0"),
      note: z.string().optional().default(""),
      active: z.boolean().optional().default(true),
    }).strict()).min(1).max(1000);
    const parsed = schema.safeParse(req.body.items);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Uvoz mora sadržavati do 1000 valjanih usluga.", errors: parsed.error.issues });
    const items = await Service.insertMany(parsed.data, { ordered: true });
    res.status(201).json({ success: true, count: items.length });
  } catch (error) { next(error); }
});

router.get("/export.csv", async (req, res, next) => {
  try {
    const items = await Service.find({ archived: false }).sort({ category: 1, name: 1 });
    const cell = (value) => {
      const safe = String(value ?? "").replace(/^[\s]*[=+\-@]/, (prefix) => `'${prefix}`).replaceAll('"', '""');
      return `"${safe}"`;
    };
    const rows = [["Naziv", "Kategorija", "Opis", "Jedinica", "Cijena rada", "Cijena materijala", "Napomena", "Aktivna"]];
    for (const item of items) {
      rows.push([item.name, item.category, item.description, item.unit, item.laborPrice.toString(), item.materialPrice.toString(), item.note, item.active ? "Da" : "Ne"]);
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="cjenik-usluga.csv"');
    res.send(`\ufeff${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`);
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Service.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.findByIdAndUpdate(req.params.id, { archived: true, active: false }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.findByIdAndUpdate(req.params.id, { archived: true, active: false }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

module.exports = router;
