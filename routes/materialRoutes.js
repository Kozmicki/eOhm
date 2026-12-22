const express = require("express");
const mongoose = require("mongoose");
const Material = require("../models/Material");
const StockAllocation = require("../models/StockAllocation");
const Offer = require("../models/Offer");
const Invoice = require("../models/Invoice");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const query = { archived: req.query.archived === "true" };
    if (req.query.search) {
      const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: regex }, { code: regex }, { manufacturer: regex }];
    }
    const items = await Material.find(query).populate("supplier", "name").sort({ name: 1 }).limit(500);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

router.post("/", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const { initialQuantity = "0", invoiceNumber = "", quantity, movements, ...editable } = req.body;
    const minimumStock = req.body.minimumStock === undefined || req.body.minimumStock === ""
      ? "0"
      : String(req.body.minimumStock);
    if (!/^\d+$/.test(minimumStock)) return res.status(400).json({ success: false, message: "Minimalna zaliha mora biti cijeli broj." });
    const initial = initialQuantity === "" ? "0" : String(initialQuantity);
    if (!["string", "number"].includes(typeof initialQuantity) || !/^\d+$/.test(initial) || !Number.isSafeInteger(Number(initial))) {
      return res.status(400).json({ success: false, message: "Početna zaliha mora biti nenegativan cijeli broj." });
    }
    if (typeof invoiceNumber !== "string" || invoiceNumber.trim().length > 250) {
      return res.status(400).json({ success: false, message: "Broj računa dobavljača može sadržavati najviše 250 znakova." });
    }
    if (invoiceNumber.trim() && Number(initial) === 0) {
      return res.status(400).json({ success: false, message: "Za unos broja računa unesite početnu zalihu veću od nule." });
    }
    const initialMovements = Number(initial) > 0 ? [{
      type: "ulaz",
      quantity: initial,
      unitPrice: editable.purchasePrice ?? "0",
      reason: "Početna zaliha",
      invoiceNumber: invoiceNumber.trim(),
    }] : [];
    const item = await Material.create({ ...editable, minimumStock, quantity: initial, movements: initialMovements });
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/movements", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const { type, reason = "", referenceType, referenceId } = req.body;
    const quantity = String(req.body.quantity ?? "");
    if (!["ulaz", "izlaz", "ispravak"].includes(type) || !/^\d+$/.test(quantity) || Number(quantity) <= 0) {
      return res.status(400).json({ success: false, message: "Vrsta kretanja ili količina nije valjana." });
    }
    if (type === "ispravak" && !req.body.absoluteQuantity) {
      return res.status(400).json({ success: false, message: "Ispravak zalihe mora sadržavati apsolutnu količinu." });
    }
    const invoiceNumber = req.body.invoiceNumber ?? "";
    if (typeof invoiceNumber !== "string" || invoiceNumber.trim().length > 250 || (type !== "ulaz" && invoiceNumber.trim())) {
      return res.status(400).json({ success: false, message: "Broj računa dobavljača može sadržavati najviše 250 znakova i unosi se samo za ulaz zalihe." });
    }
    const movement = {
      type,
      quantity,
      unitPrice: String(req.body.unitPrice || "0"),
      reason,
      invoiceNumber: invoiceNumber.trim(),
      referenceType,
      referenceId: referenceId || undefined,
    };
    let update;
    let filter = { _id: req.params.id, archived: false };
    if (type === "ispravak") {
      const absolute = String(req.body.absoluteQuantity);
      if (!/^\d+$/.test(absolute)) return res.status(400).json({ success: false, message: "Nova količina zalihe mora biti cijeli broj." });
      const material = await Material.findById(req.params.id);
      if (!material) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
      const difference = Number(absolute) - Number(material.quantity.toString());
      movement.quantity = String(Math.abs(difference));
      update = { $set: { quantity: new mongoose.Types.Decimal128(absolute) }, $push: { movements: movement } };
    } else {
      const amount = new mongoose.Types.Decimal128(quantity);
      const delta = type === "ulaz" ? amount : new mongoose.Types.Decimal128(`-${quantity}`);
      if (type === "izlaz") filter.quantity = { $gte: amount };
      update = { $inc: { quantity: delta }, $push: { movements: movement } };
    }
    const item = await Material.findOneAndUpdate(filter, update, { returnDocument: "after", runValidators: true });
    if (!item) {
      const exists = await Material.exists({ _id: req.params.id });
      if (!exists) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
      return res.status(409).json({ success: false, message: "Zaliha nije dovoljna za izlaz." });
    }
    res.status(201).json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const item = await Material.findById(req.params.id).populate("supplier", "name");
    if (!item) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const { quantity, movements, ...editable } = req.body;
    if (editable.minimumStock !== undefined && editable.minimumStock !== "") {
      if (!/^\d+$/.test(String(editable.minimumStock))) {
        return res.status(400).json({ success: false, message: "Minimalna zaliha mora biti cijeli broj." });
      }
    } else if (editable.minimumStock !== undefined) {
      editable.minimumStock = "0";
    }
    const item = await Material.findByIdAndUpdate(req.params.id, editable, { returnDocument: "after", runValidators: true });
    if (!item) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.patch("/:id/archive", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Material.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.delete("/:id", requireRole("administrator", "manager"), async (req, res, next) => {
  try {
    const item = await Material.findByIdAndUpdate(req.params.id, { archived: true }, { returnDocument: "after" });
    if (!item) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const material = await Material.findById(req.params.id);
    if (!material) return res.status(404).json({ success: false, message: "Materijal nije pronađen." });
    const hasUsage = (material.movements || []).some((movement) =>
      !["ulaz", "ispravak"].includes(movement.type) || movement.referenceType || movement.referenceId);
    const [allocation, offer, invoice] = await Promise.all([
      StockAllocation.exists({ "items.material": req.params.id }),
      Offer.exists({ "items.material": req.params.id }),
      Invoice.exists({ "items.material": req.params.id }),
    ]);
    if (hasUsage || allocation || offer || invoice) {
      return res.status(409).json({ success: false, message: "Materijal je korišten ili je povezan s ponudom, računom ili evidencijom zaliha. Možete ga arhivirati." });
    }
    const deleted = await Material.findOneAndDelete({
      _id: req.params.id,
      movements: { $not: { $elemMatch: { $or: [
        { type: { $nin: ["ulaz", "ispravak"] } },
        { referenceType: { $exists: true, $nin: ["", null] } },
        { referenceId: { $exists: true, $ne: null } },
      ] } } },
    });
    if (!deleted) return res.status(409).json({ success: false, message: "Stanje materijala se promijenilo. Osvježite i pokušajte ponovno." });
    res.json({ success: true, message: "Materijal je trajno obrisan." });
  } catch (error) { next(error); }
});

module.exports = router;
