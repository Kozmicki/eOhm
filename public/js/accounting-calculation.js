(function (root) {
  function calculateAccountingLiability(summary, values) {
    const number = (name) => Number(values[name]?.toString ? values[name].toString() : values[name] || 0);
    const revenue = Number(summary.revenue || 0);
    const expenses = Number(summary.expenses || 0);
    const taxBase = Math.max(0, revenue - expenses - number("personalDeduction"));
    const incomeTax = values.regime === "pausalni" ? 0 : taxBase * number("incomeTaxRate") / 100;
    const surtax = incomeTax * number("surtaxRate") / 100;
    const vatDue = Math.max(0, number("vatOutput") - number("vatInput"));
    const fixedTax = values.regime === "pausalni" ? number("fixedTaxAmount") : 0;
    const total = incomeTax + surtax + vatDue + number("pensionContribution")
      + number("healthContribution") + number("otherContributions") + fixedTax;
    const paid = number("paidAmount");
    return { taxBase, incomeTax, surtax, vatDue, total, paid, outstanding: Math.max(0, total - paid), netResult: revenue - expenses - total };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = calculateAccountingLiability;
  else root.calculateAccountingLiability = calculateAccountingLiability;
})(typeof window !== "undefined" ? window : globalThis);
