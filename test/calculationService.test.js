const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateOffer, calculateWorkOrderDocument, calculateProfitability } = require("../services/calculationService");

test("offer calculation applies discounts and tax with cent precision", () => {
  const result = calculateOffer([
    { name: "Kabel", unit: "metar", quantity: "3", unitPrice: "0.10", discountPercent: "5" },
  ], "25");

  assert.equal(result.items[0].lineTotal.toString(), "0.29");
  assert.equal(result.subtotal.toString(), "0.29");
  assert.equal(result.taxAmount.toString(), "0.07");
  assert.equal(result.total.toString(), "0.36");
});

test("offer calculation rejects negative amounts and out-of-range discounts", () => {
  assert.throws(() => calculateOffer([
    { name: "Rad", quantity: "1", unitPrice: "-1", discountPercent: "0" },
  ]), /ne može biti negativan/);
  assert.throws(() => calculateOffer([
    { name: "Rad", quantity: "1", unitPrice: "1", discountPercent: "101" },
  ]), /između 0 i 100/);
});

test("offer calculation rejects decimal quantities", () => {
  assert.throws(() => calculateOffer([
    { name: "Kabel", quantity: "1.5", unitPrice: "2.50", discountPercent: "0" },
  ]), /cijeli broj/);
});

test("work order PDF totals include services and issued materials without duplicating reserved items", () => {
  const result = calculateWorkOrderDocument({
    taxRate: "25",
    items: [
      { name: "Usluga", quantity: "1", unitPrice: "100", discountPercent: "0" },
      { material: "m1", name: "Kabel", quantity: "3", unitPrice: "10", discountPercent: "0" },
    ],
    materials: [
      { material: "m1", name: "Kabel", quantity: "2", unitPrice: "10" },
      { material: "m1", name: "Kabel", quantity: "2", unitPrice: "12" },
      { material: "m2", name: "Ormar", quantity: "1", unitPrice: "20" },
    ],
  });
  assert.equal(result.items.length, 4);
  assert.equal(result.items[2].quantity.toString(), "1");
  assert.equal(result.subtotal.toString(), "162.00");
  assert.equal(result.total.toString(), "202.50");
});

test("profitability calculation reports cost variance and hourly profit", () => {
  const result = calculateProfitability("2", "12.5", "20", "30", "10", "5", "100", "70");

  assert.equal(result.totalCost.toString(), "65.00");
  assert.equal(result.expectedRevenue.toString(), "100.00");
  assert.equal(result.estimatedProfit.toString(), "35.00");
  assert.equal(result.profitPerHour.toString(), "17.5000");
  assert.equal(result.marginPercent.toString(), "35.0000");
  assert.equal(result.distanceKm.toString(), "12.500");
  assert.equal(result.costVariance.toString(), "5.00");
});

test("profitability calculation avoids division by zero for hourly profit", () => {
  const result = calculateProfitability("0", "0", "0", "0", "0", "0", "10", "0");
  assert.equal(result.profitPerHour.toString(), "0.0000");
});
