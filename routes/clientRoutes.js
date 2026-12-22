const express = require("express");
const Client = require("../models/Client");
const Offer = require("../models/Offer");
const Invoice = require("../models/Invoice");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.search) {
      const search = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(search, "i");
      query.$or = ["name", "email", "oib", "phone", "city"].map((field) => ({ [field]: regex }));
    }
    if (req.query.type) query.type = req.query.type;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const [items, total] = await Promise.all([
      Client.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Client.countDocuments(query),
    ]);
    res.json({ success: true, items, total, page, limit });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Client.create(req.body);
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id/history", async (req, res, next) => {
  try {
    const client = await Client.findById(req.params.id);
    if (!client) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    const [offers, invoices] = await Promise.all([
      Offer.find({ client: client.id }).select("number status total issueDate").sort({ createdAt: -1 }),
      Invoice.find({ client: client.id }).select("number status paymentStatus total paidAmount issueDate dueDate").sort({ createdAt: -1 }),
    ]);
    res.json({ success: true, client, history: { offers, invoices } });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Client.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Client.findByIdAndUpdate(req.params.id, req.body, { returnDocument: "after", runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Client.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const item = await Client.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    await Promise.all([
      Offer.updateMany({ client: item.id }, { $set: { archived: true, status: "stornirana" } }),
      Invoice.updateMany({ client: item.id }, { $set: { archived: true } }),
    ]);
    await Client.findByIdAndDelete(item.id);
    res.json({ success: true, message: "Klijent je trajno obrisan." });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Client.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Klijent nije pronađen." });
    const [offers, invoices] = await Promise.all([
      Offer.exists({ client: item.id }),
      Invoice.exists({ client: item.id }),
    ]);
    if (offers || invoices) {
      return res.status(409).json({ success: false, message: "Klijent ima povezane poslovne podatke. Arhivirajte ga umjesto brisanja." });
    }
    await item.deleteOne();
    res.json({ success: true, message: "Klijent je obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
