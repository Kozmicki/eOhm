const mongoose = require("mongoose");

const PERCENT_SCALE = 1_000_000n;

function decimal(value) {
  return new mongoose.Types.Decimal128(String(value ?? 0));
}

function toNumber(value) {
  if (value == null) return 0;
  if (typeof value === "object" && typeof value.toString === "function") return Number(value.toString());
  return Number(value);
}

function scaledInteger(value, scaleDigits, field) {
  const raw = value?.toString ? value.toString() : String(value ?? 0);
  const match = raw.match(/^(-?)(\d+)(?:\.(\d*))?$/);
  if (!match) throw Object.assign(new Error(`${field} mora biti konačan decimalni broj.`), { status: 400 });
  const scale = 10n ** BigInt(scaleDigits);
  const fraction = match[3] || "";
  const kept = fraction.slice(0, scaleDigits).padEnd(scaleDigits, "0");
  let result = BigInt(match[2]) * scale + BigInt(kept || "0");
  if (fraction.length > scaleDigits && fraction[scaleDigits] >= "5") result += 1n;
  return match[1] === "-" ? -result : result;
}

function roundDivide(numerator, denominator) {
  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator < 0n ? -numerator : numerator;
  return sign * ((absolute + denominator / 2n) / denominator);
}

function fixedDecimal(value, places) {
  const scale = 10n ** BigInt(places);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / scale;
  const fraction = String(absolute % scale).padStart(places, "0");
  return `${negative ? "-" : ""}${whole}${places ? `.${fraction}` : ""}`;
}

function moneyCents(value, field) {
  const cents = scaledInteger(value, 2, field);
  if (cents < 0n) throw Object.assign(new Error(`${field} ne može biti negativan.`), { status: 400 });
  return cents;
}

function toCents(value) {
  return scaledInteger(value, 2, "Novčani iznos");
}

function fromCents(value) {
  return fixedDecimal(value, 2);
}

function calculateOffer(items = [], taxRate = 25) {
  if (!Array.isArray(items)) throw Object.assign(new Error("Stavke moraju biti polje."), { status: 400 });
  const taxRateScaled = scaledInteger(taxRate, 4, "Porezna stopa");
  if (taxRateScaled < 0n || taxRateScaled > 1_000_000n) {
    throw Object.assign(new Error("Porezna stopa mora biti između 0 i 100%."), { status: 400 });
  }

  let subtotalCents = 0n;
  const normalizedItems = items.map((item, index) => {
    const source = typeof item.toObject === "function" ? item.toObject() : item;
    const quantityText = item.quantity?.toString ? item.quantity.toString() : String(item.quantity ?? "");
    if (!/^\d+$/.test(quantityText)) {
      throw Object.assign(new Error(`Količina stavke ${index + 1} mora biti cijeli broj.`), { status: 400 });
    }
    const quantity = BigInt(quantityText);
    const unitPriceCents = moneyCents(item.unitPrice, `Cijena stavke ${index + 1}`);
    const discountScaled = scaledInteger(item.discountPercent ?? 0, 4, `Popust stavke ${index + 1}`);
    if (quantity <= 0n) throw Object.assign(new Error(`Količina stavke ${index + 1} mora biti veća od nule.`), { status: 400 });
    if (discountScaled < 0n || discountScaled > 1_000_000n) {
      throw Object.assign(new Error(`Popust stavke ${index + 1} mora biti između 0 i 100%.`), { status: 400 });
    }

    const lineSubtotalCents = unitPriceCents * quantity;
    const lineTotalCents = roundDivide(lineSubtotalCents * (PERCENT_SCALE - discountScaled), PERCENT_SCALE);
    subtotalCents += lineTotalCents;
    return {
      ...source,
      quantity: decimal(String(quantity)),
      unitPrice: decimal(fixedDecimal(unitPriceCents, 2)),
      discountPercent: decimal(fixedDecimal(discountScaled, 4)),
      lineTotal: decimal(fixedDecimal(lineTotalCents, 2)),
    };
  });

  const taxCents = roundDivide(subtotalCents * taxRateScaled, PERCENT_SCALE);
  return {
    items: normalizedItems,
    subtotal: decimal(fixedDecimal(subtotalCents, 2)),
    taxAmount: decimal(fixedDecimal(taxCents, 2)),
    total: decimal(fixedDecimal(subtotalCents + taxCents, 2)),
  };
}

function calculateWorkOrderDocument(order) {
  const items = [...(order.items || [])];
  const covered = new Map();
  for (const item of items) {
    if (!item.material) continue;
    const id = String(item.material._id || item.material);
    covered.set(id, (covered.get(id) || 0n) + BigInt(item.quantity.toString()));
  }
  for (const material of order.materials || []) {
    const id = String(material.material?._id || material.material);
    const count = BigInt(material.quantity.toString());
    const available = covered.get(id) || 0n;
    const used = count < available ? count : available;
    covered.set(id, available - used);
    if (count > used) items.push({
      name: material.name, unit: material.unit, quantity: String(count - used),
      unitPrice: material.unitPrice, discountPercent: "0",
    });
  }
  return { ...calculateOffer(items, order.taxRate || "0"), taxRate: order.taxRate || "0" };
}

function calculateProfitability(expectedHours, distance, fuelCost, materialCost, assistantsCost, otherCosts, plannedPrice, actualCosts = 0) {
  const hoursScaled = scaledInteger(expectedHours ?? 0, 4, "Radni sati");
  const kmScaled = scaledInteger(distance ?? 0, 3, "Udaljenost");
  if (hoursScaled < 0n || kmScaled < 0n) {
    throw Object.assign(new Error("Radni sati i udaljenost ne mogu biti negativni."), { status: 400 });
  }
  const totalCostCents = moneyCents(fuelCost ?? 0, "Trošak goriva")
    + moneyCents(materialCost ?? 0, "Trošak materijala")
    + moneyCents(assistantsCost ?? 0, "Trošak pomoćnih radnika")
    + moneyCents(otherCosts ?? 0, "Ostali troškovi");
  const revenueCents = moneyCents(plannedPrice ?? 0, "Planirana cijena");
  const actualCostCents = moneyCents(actualCosts ?? 0, "Stvarni troškovi");
  const profitCents = revenueCents - totalCostCents;
  const hourlyProfit = hoursScaled > 0n
    ? roundDivide(profitCents * 1_000_000n, hoursScaled)
    : 0n;
  const marginScaled = revenueCents > 0n
    ? roundDivide(profitCents * 1_000_000n, revenueCents)
    : 0n;

  return {
    totalCost: decimal(fixedDecimal(totalCostCents, 2)),
    expectedRevenue: decimal(fixedDecimal(revenueCents, 2)),
    estimatedProfit: decimal(fixedDecimal(profitCents, 2)),
    profitPerHour: decimal(fixedDecimal(hourlyProfit, 4)),
    marginPercent: decimal(fixedDecimal(marginScaled, 4)),
    distanceKm: decimal(fixedDecimal(kmScaled, 3)),
    actualCosts: decimal(fixedDecimal(actualCostCents, 2)),
    costVariance: decimal(fixedDecimal(actualCostCents - totalCostCents, 2)),
  };
}

module.exports = { decimal, toNumber, toCents, fromCents, calculateOffer, calculateWorkOrderDocument, calculateProfitability };
