const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateOffer, calculateProfitability } = require("../services/calculationService");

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
