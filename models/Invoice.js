const mongoose = require("mongoose");

const invoiceItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: "" },
  unit: { type: String, default: "komad" },
  quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
  unitPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
  discountPercent: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  lineTotal: { type: mongoose.Schema.Types.Decimal128, required: true },
}, { _id: true });

const invoiceSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  offer: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder", default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  issueDate: { type: Date, required: true, default: Date.now },
  dueDate: { type: Date, required: true },
  items: { type: [invoiceItemSchema], default: [] },
  subtotal: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  taxRate: { type: mongoose.Schema.Types.Decimal128, default: "25" },
  taxAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  total: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  paidAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  paymentMethod: { type: String, enum: ["transakcijski račun", "gotovina", "kartica", "virmansko", "ostalo"], default: "transakcijski račun" },
  status: { type: String, enum: ["nacrt", "izdan", "djelomično plaćen", "plaćen", "dospio", "storniran"], default: "nacrt", index: true },
  fiscalized: { type: Boolean, default: false },
  eracunReady: { type: Boolean, default: false },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false },
  snapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

invoiceSchema.index({ project: 1, issueDate: -1 });
module.exports = mongoose.model("Invoice", invoiceSchema);
