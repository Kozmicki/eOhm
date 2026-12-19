const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true, index: true },
  amount: { type: mongoose.Schema.Types.Decimal128, required: true },
  date: { type: Date, required: true, default: Date.now },
  method: { type: String, default: "transakcijski račun" },
  reference: { type: String, default: "" },
  notes: { type: String, default: "" },
}, { timestamps: true });

paymentSchema.index({ date: -1 });
module.exports = mongoose.model("Payment", paymentSchema);
