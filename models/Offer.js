const mongoose = require("mongoose");

const offerItemSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", default: null },
  material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", default: null },
  name: { type: String, required: true },
  description: { type: String, default: "" },
  unit: { type: String, default: "komad" },
  category: { type: String, default: "" },
  quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
  unitPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
  discountPercent: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  lineTotal: { type: mongoose.Schema.Types.Decimal128, required: true },
  isMaterial: { type: Boolean, default: false },
}, { _id: true });

const offerSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  issueDate: { type: Date, required: true, default: Date.now },
  validUntil: { type: Date, required: true },
  description: { type: String, default: "" },
  items: { type: [offerItemSchema], default: [] },
  subtotal: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  discount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  taxRate: { type: mongoose.Schema.Types.Decimal128, default: "25" },
  taxAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  total: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  executionPeriod: { type: String, default: "" },
  paymentTerms: { type: String, default: "" },
  notes: { type: String, default: "" },
  status: { type: String, enum: ["nacrt", "poslana", "prihvaćena", "odbijena", "istekla", "stornirana"], default: "nacrt", index: true },
  convertedWorkOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder", default: null },
  stockAllocation: { type: mongoose.Schema.Types.ObjectId, ref: "StockAllocation", default: null },
  archived: { type: Boolean, default: false },
  snapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

module.exports = mongoose.model("Offer", offerSchema);
