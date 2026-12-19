const mongoose = require("mongoose");

const workOrderSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  offer: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  location: { type: String, default: "" },
  description: { type: String, default: "" },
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
