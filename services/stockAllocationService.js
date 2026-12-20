const mongoose = require("mongoose");
const Material = require("../models/Material");
const StockAllocation = require("../models/StockAllocation");
const Offer = require("../models/Offer");
const Invoice = require("../models/Invoice");
const WorkOrder = require("../models/WorkOrder");

const decimal = (value) => mongoose.Types.Decimal128.fromString(String(value));

function stockError(message, status = 409) {
  return Object.assign(new Error(message), { status });
}

function quantity(value) {
  const text = String(value ?? "");
  if (!/^\d+$/.test(text)) throw stockError("Količina materijala mora biti cijeli broj.", 400);
  return BigInt(text);
}

async function stockTransaction(work) {
  const session = await mongoose.startSession();
  try {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        let result;
        await session.withTransaction(async () => { result = await work(session); });
        return result;
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.number || attempt === 99) throw error;
      }
    }
  } catch (error) {
    if (error.code === 20 || error.code === 303 || error.message?.includes("Transaction numbers are only allowed")) {
      throw stockError("Za promjene zaliha potrebna je MongoDB replika s podrškom za transakcije.", 503);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function prepareMaterialItems(items, session) {
  const normalized = [];
  for (const raw of items) {
    const item = typeof raw.toObject === "function" ? raw.toObject() : { ...raw };
    if (!item.material && !item.isMaterial) {
      normalized.push(item);
      continue;
    }
    const id = item.material?._id || item.material;
    if (!mongoose.isValidObjectId(id)) throw stockError("Odaberite valjani materijal iz skladišta.", 400);
    const material = await Material.findOne({ _id: id, archived: false }).session(session);
    if (!material) throw stockError("Materijal više nije dostupan u skladištu.", 409);
    if (quantity(item.quantity) <= 0n) throw stockError("Količina materijala mora biti veća od nule.", 400);
    normalized.push({
      ...item,
      material: material._id,
      isMaterial: true,
      name: material.name,
      unit: material.unit,
      unitPrice: material.salePrice,
    });
  }
  return normalized;
}

function requestedMaterials(items) {
  const totals = new Map();
  for (const item of items) {
    if (!item.material) continue;
    const id = String(item.material._id || item.material);
    totals.set(id, (totals.get(id) || 0n) + quantity(item.quantity));
  }
  return totals;
}

async function checkMaterialAvailability(items, session) {
  for (const [id, count] of requestedMaterials(items)) {
    const material = await Material.findOne({ _id: id, archived: false, quantity: { $gte: decimal(count) } }).session(session || null);
    if (!material) throw stockError("Nema dovoljne količine materijala na skladištu ili materijal više nije dostupan.");
  }
}

async function changeMaterial(materialId, amount, unitCost, allocationId, session) {
  const outbound = amount > 0n;
  const absolute = outbound ? amount : -amount;
  if (!absolute) return;
  const filter = { _id: materialId };
  if (outbound) {
    filter.archived = false;
    filter.quantity = { $gte: decimal(absolute) };
  }
  const updated = await Material.findOneAndUpdate(filter, {
    $inc: { quantity: decimal(-amount) },
    $push: { movements: {
      type: outbound ? "izlaz" : "ulaz",
      quantity: decimal(absolute),
      unitPrice: unitCost,
      reason: outbound ? "Materijal na dokumentu" : "Povrat materijala s dokumenta",
      referenceType: outbound ? "StockAllocation" : "StockAllocationReturn",
      referenceId: allocationId,
    } },
  }, { new: true, session });
  if (!updated) throw stockError("Nema dovoljne količine materijala na skladištu ili materijal više nije dostupan.");
}

async function syncAllocation(allocation, items, session) {
  if (allocation.released) throw stockError("Materijal na dokumentu već je vraćen u skladište.");
  const requested = requestedMaterials(items);
  const entries = new Map(allocation.items.map((entry) => [String(entry.material), entry]));
  for (const id of new Set([...entries.keys(), ...requested.keys()])) {
    let entry = entries.get(id);
    const target = requested.get(id) || 0n;
    const current = entry ? quantity(entry.quantity) : 0n;
    if (entry && target < quantity(entry.issued)) {
      throw stockError("Količina ne može biti manja od već izdanog materijala na radnom nalogu.");
    }
    if (target > current) {
      const material = await Material.findOne({ _id: id, archived: false }).session(session);
      if (!material) throw stockError("Materijal više nije dostupan u skladištu.");
      const extra = target - current;
      await changeMaterial(id, extra, material.purchasePrice, allocation._id, session);
      if (!entry) {
        allocation.items.push({ material: id, quantity: decimal(0), issued: decimal(0), lots: [] });
        entry = allocation.items[allocation.items.length - 1];
      }
      entry.lots.push({ quantity: decimal(extra), unitCost: material.purchasePrice });
    } else if (target < current) {
      let remaining = current - target;
      while (remaining > 0n) {
        const lot = entry.lots[entry.lots.length - 1];
        if (!lot) throw stockError("Nedostaju podaci o nabavnoj cijeni materijala.");
        const lotQuantity = quantity(lot.quantity);
        const returned = remaining < lotQuantity ? remaining : lotQuantity;
        await changeMaterial(id, -returned, lot.unitCost, allocation._id, session);
        remaining -= returned;
        if (returned === lotQuantity) entry.lots.pop();
        else lot.quantity = decimal(lotQuantity - returned);
      }
    }
    if (entry) entry.quantity = decimal(target);
  }
  await allocation.save({ session });
}

async function createAllocation(items, session) {
  if (!items.some((item) => item.material)) return null;
  const allocation = new StockAllocation({ items: [] });
  await syncAllocation(allocation, items, session);
  return allocation;
}

async function releaseIfUnused(allocationId, session) {
  if (!allocationId) return;
  const existing = await StockAllocation.findById(allocationId).session(session);
  if (!existing) throw stockError("Nedostaje evidencija zaliha dokumenta.");
  if (existing.released) return;
  const allocation = await StockAllocation.findOneAndUpdate(
    { _id: allocationId, released: false }, { $inc: { __v: 1 } }, { new: true, session }
  );
  if (!allocation) throw stockError("Evidencija zaliha više nije dostupna.");
  const offer = await Offer.exists({ stockAllocation: allocationId, status: "prihvaćena" }).session(session);
  const invoice = await Invoice.exists({ stockAllocation: allocationId, status: { $nin: ["odbijen", "storniran"] } }).session(session);
  const workOrder = await WorkOrder.exists({ stockAllocation: allocationId }).session(session);
  if (offer || invoice || workOrder) return;
  for (const entry of allocation.items) entry.issued = decimal(0);
  await syncAllocation(allocation, [], session);
  allocation.released = true;
  await allocation.save({ session });
  await Offer.updateMany({ stockAllocation: allocationId, status: { $ne: "prihvaćena" } }, { $set: { stockAllocation: null } }, { session });
}

module.exports = {
  stockTransaction,
  prepareMaterialItems,
  requestedMaterials,
  checkMaterialAvailability,
  syncAllocation,
  createAllocation,
  releaseIfUnused,
  quantity,
  decimal,
};
