const test = require("node:test");
const assert = require("node:assert/strict");
const calculate = require("../public/js/accounting-calculation");

test("accounting estimate includes taxes, VAT and contributions without subtracting payments", () => {
  const result = calculate({ revenue: 1000, expenses: 200 }, {
    regime: "stvarni", personalDeduction: "100", incomeTaxRate: "20", surtaxRate: "10",
    vatOutput: "25", vatInput: "10", pensionContribution: "30", healthContribution: "20",
    otherContributions: "5", fixedTaxAmount: "999", paidAmount: "50",
  });
  assert.equal(result.taxBase, 700);
  assert.equal(result.total, 224);
  assert.equal(result.outstanding, 174);
});

test("flat-rate estimate uses fixed tax and does not create negative tax or VAT", () => {
  const result = calculate({ revenue: 0, expenses: 100 }, {
    regime: "pausalni", incomeTaxRate: "20", fixedTaxAmount: "40",
    vatOutput: "5", vatInput: "15", healthContribution: "10",
  });
  assert.equal(result.taxBase, 0);
  assert.equal(result.incomeTax, 0);
  assert.equal(result.vatDue, 0);
  assert.equal(result.total, 50);
});
