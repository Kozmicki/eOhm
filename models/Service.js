const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, index: true },
  category: { type: String, required: true, index: true },
  subcategory: { type: String, trim: true, default: "", index: true },
  description: { type: String, default: "" },
  unit: { type: String, enum: ["komad", "metar", "kvadratni metar", "sat", "komplet", "paušal"], default: "komad" },
  laborPrice: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  materialPrice: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  note: { type: String, default: "" },
  active: { type: Boolean, default: true, index: true },
  archived: { type: Boolean, default: false, index: true },
}, { timestamps: true });

serviceSchema.index({ category: 1, active: 1 });
serviceSchema.index({ category: 1, subcategory: 1, active: 1 });
serviceSchema.index({ name: "text", description: "text", category: "text", subcategory: "text" });
module.exports = mongoose.model("Service", serviceSchema);
