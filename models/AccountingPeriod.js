const mongoose = require("mongoose");

const accountingPeriodSchema = new mongoose.Schema({
  period: { type: String, required: true, unique: true, index: true },
  regime: { type: String, enum: ["stvarni", "pausalni"], default: "stvarni" },
  manualRevenue: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  manualExpenses: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  personalDeduction: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  incomeTaxRate: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  surtaxRate: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  vatOutput: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  vatInput: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  pensionContribution: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  healthContribution: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  otherContributions: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  fixedTaxAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  paidAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  notes: { type: String, default: "" },
}, { timestamps: true });

module.exports = mongoose.model("AccountingPeriod", accountingPeriodSchema);
