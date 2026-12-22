const express = require("express");
const Service = require("../models/Service");
const { requireAuth, requireRole } = require("../middleware/auth");
const { parseImportedServices } = require("../services/serviceImportService");

function isTwoDecimalPrice(value) {
  if (value === undefined || value === null || value === "") return true;
  const text = String(value).replace(",", ".");
  return /^\d+(?:\.\d{1,2})?$/.test(text) && Number(text) >= 0;
}

function validateServicePrices(body) {
  return isTwoDecimalPrice(body.laborPrice)
    && isTwoDecimalPrice(body.materialPrice);
}

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.active !== undefined) query.active = req.query.active === "true";
    if (req.query.category) query.category = req.query.category;
    if (req.query.search) {
      const escapedSearch = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escapedSearch, "i");
      query.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { category: searchRegex },
      ];
    }
    const items = await Service.find(query).sort({ category: 1, name: 1 }).limit(1000);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    if (!validateServicePrices(req.body)) {
      return res.status(400).json({ success: false, message: "Cijene moraju imati najviše dvije decimale." });
    }
    const item = await Service.create(req.body);
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/import", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const sourceItems = Array.isArray(req.body) ? req.body : req.body.items;
    const parsed = parseImportedServices(sourceItems);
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
    if (!validateServicePrices(req.body)) {
      return res.status(400).json({ success: false, message: "Cijene moraju imati najviše dvije decimale." });
    }
    const item = await Service.findByIdAndUpdate(req.params.id, req.body, { returnDocument: "after", runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.findByIdAndUpdate(req.params.id, { archived: true, active: false }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Service.findByIdAndUpdate(req.params.id, { archived: true, active: false }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const deleted = await Service.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Usluga nije pronađena." });
    res.json({ success: true, message: "Usluga je trajno obrisana." });
  } catch (error) { next(error); }
});

module.exports = router;
