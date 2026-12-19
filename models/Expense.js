const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema({
  category: { type: String, enum: ["nabava materijala", "gorivo", "održavanje vozila", "alat", "servis opreme", "knjigovodstvo", "osiguranje", "doprinose", "porezi", "ostali poslovni troškovi"], required: true, index: true },
  description: { type: String, required: true },
  amount: { type: mongoose.Schema.Types.Decimal128, required: true },
  date: { type: Date, required: true, default: Date.now, index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  invoiceDocument: { type: String, default: "" },
  isOwnerDraw: { type: Boolean, default: false },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

expenseSchema.index({ date: -1, category: 1 });
expenseSchema.index({ project: 1, date: -1 });
module.exports = mongoose.model("Expense", expenseSchema);
