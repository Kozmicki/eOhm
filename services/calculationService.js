const mongoose = require("mongoose");

function decimal(value) {
  return new mongoose.Types.Decimal128(String(value ?? 0));
}

function toNumber(value) {
  if (value == null) return 0;
  if (typeof value === "object" && typeof value.toString === "function") return Number(value.toString());
  return Number(value);
}

function calculateOffer(items = [], taxRate = 25) {
  let subtotal = 0;
  const normalizedItems = items.map((item) => {
    const quantity = toNumber(item.quantity);
    const unitPrice = toNumber(item.unitPrice);
    const discountPercent = toNumber(item.discountPercent);
    const lineSubtotal = quantity * unitPrice;
    const lineTotal = lineSubtotal * (1 - discountPercent / 100);
    subtotal += lineTotal;
    return {
      ...item,
      quantity: decimal(quantity),
      unitPrice: decimal(unitPrice),
      discountPercent: decimal(discountPercent),
      lineTotal: decimal(lineTotal),
    };
  });
  const subtotalNumber = subtotal;
  const taxAmount = subtotalNumber * toNumber(taxRate) / 100;
  return {
    items: normalizedItems,
    subtotal: decimal(subtotalNumber),
    taxAmount: decimal(taxAmount),
    total: decimal(subtotalNumber + taxAmount),
  };
}

function calculateProfitability(expectedHours, distance, fuelCost, materialCost, assistantsCost, otherCosts, plannedPrice) {
  const costs = [expectedHours, distance, fuelCost, materialCost, assistantsCost, otherCosts, plannedPrice].map(toNumber);
  const [hours, , fuel, material, assistants, other, price] = costs;
  const totalCost = fuel + material + assistants + other;
  const profit = price - totalCost;
  const hourlyProfit = hours > 0 ? profit / hours : 0;
  const margin = price > 0 ? profit / price * 100 : 0;
  return {
    totalCost: decimal(totalCost),
    expectedRevenue: decimal(price),
    estimatedProfit: decimal(profit),
    profitPerHour: decimal(hourlyProfit),
    marginPercent: decimal(margin),
  };
}

module.exports = { decimal, toNumber, calculateOffer, calculateProfitability };
