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
const { calculateOffer } = require("../services/calculationService");
const StockAllocation = require("../models/StockAllocation");
const { stockTransaction, requestedMaterials, syncAllocation, releaseIfUnused, quantity: stockQuantity, decimal: stockDecimal } = require("../services/stockAllocationService");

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
    const { number, materials, status, archived, stockAllocation, items, ...input } = req.body;
    if (Array.isArray(items) && items.some((entry) => entry.material || entry.isMaterial)) {
      return res.status(409).json({ success: false, message: "Materijal na radnom nalogu dodajte kroz izdavanje materijala." });
    }
    if (input.offer) {
      const item = await stockTransaction(async (session) => {
        const offer = await Offer.findById(input.offer).session(session);
        if (!offer || offer.archived || ["odbijena", "istekla", "stornirana"].includes(offer.status)) {
          throw Object.assign(new Error("Povezana ponuda nije dostupna."), { status: 409 });
        }
        if (offer.status !== "prihvaćena" && offer.items.some((entry) => entry.material)) {
          throw Object.assign(new Error("Ponuda s materijalom mora biti prihvaćena prije izrade radnog naloga."), { status: 409 });
        }
        if (offer.stockAllocation) {
          const allocation = await StockAllocation.findOneAndUpdate(
            { _id: offer.stockAllocation, released: false }, { $inc: { __v: 1 } }, { new: true, session }
          );
          if (!allocation) throw Object.assign(new Error("Materijal ponude više nije rezerviran."), { status: 409 });
        }
        const totals = calculateOffer(offer.items, offer.taxRate);
        const order = await createWithAvailableNumber("RN", WorkOrder, {
          ...input, client: offer.client, offer: offer.id, project: offer.project,
          status: "novi", ...totals, taxRate: offer.taxRate, stockAllocation: offer.stockAllocation,
        }, session);
        if (order.project) await Project.findByIdAndUpdate(order.project, { $addToSet: { workOrders: order.id } }, { session });
        return order;
      });
      return res.status(201).json({ success: true, item });
    }
    const totals = Array.isArray(items) ? calculateOffer(items, "0") : null;
    const item = await createWithAvailableNumber("RN", WorkOrder, {
      ...input,
      status: "novi",
      ...(totals || { items: [], subtotal: "0", taxRate: "0", taxAmount: "0", total: "0" }),
    });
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
      number, materials, status, archived, offer, client, project, stockAllocation, items,
      ...editable
    } = req.body;
    if (Array.isArray(items)) {
      const current = await WorkOrder.findById(req.params.id);
      if (!current) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
      if (current.stockAllocation) {
        const before = requestedMaterials(current.items);
        const after = requestedMaterials(items);
        if ([...new Set([...before.keys(), ...after.keys()])].some((id) => before.get(id) !== after.get(id))) {
          return res.status(409).json({ success: false, message: "Materijal preuzet s ponude mijenja se na povezanom dokumentu." });
        }
      } else if (items.some((entry) => entry.material || entry.isMaterial)) {
        return res.status(409).json({ success: false, message: "Materijal na radnom nalogu dodajte kroz izdavanje materijala." });
      }
    }
    const totals = Array.isArray(items) ? calculateOffer(items, "0") : null;
    const item = await WorkOrder.findByIdAndUpdate(
      req.params.id,
      { ...editable, ...(totals || {}) },
      { new: true, runValidators: true }
    );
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
    if (!/^\d+$/.test(quantity) || Number(quantity) <= 0) return res.status(400).json({ success: false, message: "Količina mora biti cijeli broj veći od nule." });
    if (workOrder.stockAllocation) {
      const updated = await stockTransaction(async (session) => {
        const order = await WorkOrder.findById(workOrder.id).session(session);
        const allocation = await StockAllocation.findById(order.stockAllocation).session(session);
        if (!allocation || allocation.released) throw Object.assign(new Error("Materijal više nije rezerviran."), { status: 409 });
        const entry = allocation.items.find((item) => String(item.material) === material.id);
        const available = entry ? stockQuantity(entry.quantity) - stockQuantity(entry.issued) : 0n;
        const count = BigInt(quantity);
        const reserved = count < available ? count : available;
        const extra = count - reserved;
        if (extra) {
          const requested = allocation.items.map((item) => ({ material: item.material, quantity: item.quantity }));
          const existing = requested.find((item) => String(item.material) === material.id);
          if (existing) existing.quantity = stockDecimal(stockQuantity(existing.quantity) + extra);
          else requested.push({ material: material.id, quantity: stockDecimal(extra) });
          await syncAllocation(allocation, requested, session);
        }
        const allocated = allocation.items.find((item) => String(item.material) === material.id);
        allocated.issued = stockDecimal(stockQuantity(allocated.issued) + count);
        await allocation.save({ session });
        order.materials.push({
          material: material.id, name: material.name, quantity, unit: material.unit, unitPrice: material.salePrice,
          allocationReserved: stockDecimal(reserved), allocationExtra: stockDecimal(extra),
        });
        await order.save({ session });
        return order;
      });
      return res.json({ success: true, item: updated });
    }
    const amount = new mongoose.Types.Decimal128(quantity);
    const movementId = new mongoose.Types.ObjectId();
    const movement = {
      _id: movementId,
      type: "izlaz",
      quantity,
      unitPrice: material.purchasePrice,
      reason: `Radni nalog ${workOrder.number}`,
      referenceType: "WorkOrderCost",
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

router.post("/:id/permanent-delete", requireRole("administrator"), async (req, res, next) => {
  try {
    const item = await WorkOrder.findById(req.params.id);
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    if (item.stockAllocation) {
      await stockTransaction(async (session) => {
        const order = await WorkOrder.findById(item.id).session(session);
        if (!order) throw Object.assign(new Error("Radni nalog nije pronađen."), { status: 404 });
        const allocation = await StockAllocation.findById(order.stockAllocation).session(session);
        if (!allocation || allocation.released) throw Object.assign(new Error("Nedostaje evidencija zaliha naloga."), { status: 409 });
        const requested = allocation.items.map((entry) => ({ material: entry.material, quantity: entry.quantity }));
        for (const line of order.materials) {
          const entry = allocation.items.find((value) => String(value.material) === String(line.material));
          if (!entry) throw Object.assign(new Error("Nedostaje evidencija izdanog materijala."), { status: 409 });
          const reserved = stockQuantity(line.allocationReserved);
          const extra = stockQuantity(line.allocationExtra);
          entry.issued = stockDecimal(stockQuantity(entry.issued) - reserved - extra);
          const target = requested.find((value) => String(value.material) === String(line.material));
          target.quantity = stockDecimal(stockQuantity(target.quantity) - extra);
        }
        await syncAllocation(allocation, requested, session);
        await Invoice.updateMany({ workOrder: order.id }, { $set: { workOrder: null } }, { session });
        await Offer.updateMany({ convertedWorkOrder: order.id }, { $set: { convertedWorkOrder: null } }, { session });
        await Document.updateMany({ workOrder: order.id }, { $set: { workOrder: null } }, { session });
        await Project.updateMany({ workOrders: order.id }, { $pull: { workOrders: order.id } }, { session });
        await WorkOrder.findByIdAndDelete(order.id, { session });
        await releaseIfUnused(allocation.id, session);
      });
      return res.json({ success: true, message: "Nalog je trajno obrisan." });
    }
    if (item.materials.length) {
      await stockTransaction(async (session) => {
        const order = await WorkOrder.findById(item.id).session(session);
        if (!order) throw Object.assign(new Error("Radni nalog nije pronađen."), { status: 404 });
        if (order.stockAllocation) throw Object.assign(new Error("Nalog se promijenio. Osvježite i pokušajte ponovno."), { status: 409 });
        const ids = [...new Set(order.materials.map((line) => String(line.material)))];
        for (const id of ids) {
          const material = await Material.findById(id).session(session);
          if (!material) throw Object.assign(new Error("Nedostaje materijal radnog naloga."), { status: 409 });
          const movements = material.movements.filter((movement) =>
            ["WorkOrder", "WorkOrderCost"].includes(movement.referenceType) && String(movement.referenceId) === order.id);
          const issued = order.materials.filter((line) => String(line.material) === id)
            .reduce((sum, line) => sum + stockQuantity(line.quantity), 0n);
          const recorded = movements.reduce((sum, movement) => sum + stockQuantity(movement.quantity), 0n);
          if (issued !== recorded) throw Object.assign(new Error("Evidencija izdanog materijala naloga nije potpuna."), { status: 409 });
          for (const movement of movements) {
            material.quantity = stockDecimal(stockQuantity(material.quantity) + stockQuantity(movement.quantity));
            material.movements.push({
              type: "ulaz", quantity: movement.quantity, unitPrice: movement.unitPrice,
              reason: `Povrat materijala naloga ${order.number}`,
              referenceType: movement.referenceType === "WorkOrderCost" ? "WorkOrderReturn" : "WorkOrderLegacyReturn",
              referenceId: order.id,
            });
          }
          await material.save({ session });
        }
        await Invoice.updateMany({ workOrder: order.id }, { $set: { workOrder: null } }, { session });
        await Offer.updateMany({ convertedWorkOrder: order.id }, { $set: { convertedWorkOrder: null } }, { session });
        await Document.updateMany({ workOrder: order.id }, { $set: { workOrder: null } }, { session });
        await Project.updateMany({ workOrders: order.id }, { $pull: { workOrders: order.id } }, { session });
        await WorkOrder.findByIdAndDelete(order.id, { session });
      });
      return res.json({ success: true, message: "Nalog je trajno obrisan." });
    }
    const deleted = await WorkOrder.findOneAndDelete({ _id: item.id, stockAllocation: null, materials: { $size: 0 } });
    if (!deleted) return res.status(409).json({ success: false, message: "Nalog se promijenio. Osvježite i pokušajte ponovno." });
    await Promise.all([
      Invoice.updateMany({ workOrder: item.id }, { $set: { workOrder: null } }),
      Offer.updateMany({ convertedWorkOrder: item.id }, { $set: { convertedWorkOrder: null } }),
      Document.updateMany({ workOrder: item.id }, { $set: { workOrder: null } }),
      Project.updateMany({ workOrders: item.id }, { $pull: { workOrders: item.id } }),
    ]);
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
