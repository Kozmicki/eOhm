const mongoose = require("mongoose");

const workOrderItemSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", default: null },
  material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", default: null },
  isMaterial: { type: Boolean, default: false },
  name: { type: String, required: true },
  description: { type: String, default: "" },
  unit: { type: String, default: "komad" },
  quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
  unitPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
  discountPercent: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  lineTotal: { type: mongoose.Schema.Types.Decimal128, required: true },
  category: { type: String, default: "" },
}, { _id: true });

const workOrderSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  offer: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null },
  stockAllocation: { type: mongoose.Schema.Types.ObjectId, ref: "StockAllocation", default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  location: { type: String, default: "" },
  description: { type: String, default: "" },
  items: { type: [workOrderItemSchema], default: [] },
  subtotal: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  taxRate: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  taxAmount: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  total: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  plannedStart: Date,
  plannedEnd: Date,
  actualStart: Date,
  actualEnd: Date,
  assignedWorkers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  laborHours: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  materials: [{
    material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", required: true },
    name: String,
    quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
    unit: String,
    unitPrice: { type: mongoose.Schema.Types.Decimal128, default: "0" },
    allocationReserved: { type: mongoose.Schema.Types.Decimal128, default: "0" },
    allocationExtra: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  }],
  additionalWorks: { type: String, default: "" },
  photosBefore: [{ type: String }],
  photosAfter: [{ type: String }],
  notes: { type: String, default: "" },
  status: { type: String, enum: ["novi", "planiran", "u tijeku", "na čekanju", "završen", "predan klijentu"], default: "novi", index: true },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

workOrderSchema.index({ project: 1, status: 1 });
module.exports = mongoose.model("WorkOrder", workOrderSchema);
