const mongoose = require("mongoose");

const invoiceItemSchema = new mongoose.Schema({
  material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", default: null },
  isMaterial: { type: Boolean, default: false },
  name: { type: String, required: true },
  description: { type: String, default: "" },
  unit: { type: String, default: "komad" },
  category: { type: String, default: "" },
  quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
  unitPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
  discountPercent: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  lineTotal: { type: mongoose.Schema.Types.Decimal128, required: true },
}, { _id: true });

const externalResponseSchema = new mongoose.Schema({
  provider: { type: String, required: true },
  operation: {
    type: String,
    enum: ["fiskalizacija_izdavanja", "fiskalizacija_zaprimanja", "eracun_izdavanje", "eracun_zaprimanje", "eizvjestavanje"],
    required: true,
  },
  receivedAt: { type: Date, required: true },
  identifiers: { type: mongoose.Schema.Types.Mixed, default: {} },
  errorMessage: { type: String, default: "" },
  response: { type: mongoose.Schema.Types.Mixed, required: true },
  outcome: { type: String, enum: ["pending", "accepted", "rejected"] },
}, { _id: true, strict: "throw" });

const invoiceSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  offer: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder", default: null },
  stockAllocation: { type: mongoose.Schema.Types.ObjectId, ref: "StockAllocation", default: null },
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
  status: {
    type: String,
    enum: ["nacrt", "spreman_za_izdavanje", "poslan_na_fiskalizaciju", "fiskaliziran", "odbijen", "storniran"],
    default: "nacrt",
    index: true,
  },
  paymentStatus: {
    type: String,
    enum: ["neplaćen", "djelomično plaćen", "plaćen", "dospio"],
    default: "neplaćen",
    index: true,
  },
  externalResponses: { type: [externalResponseSchema], default: [] },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false },
  snapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

invoiceSchema.index({ project: 1, issueDate: -1 });
module.exports = mongoose.model("Invoice", invoiceSchema);
