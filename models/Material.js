const mongoose = require("mongoose");

const materialSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, trim: true, default: "" },
  manufacturer: { type: String, default: "" },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", default: null },
  purchasePrice: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  salePrice: { type: mongoose.Schema.Types.Decimal128, required: true, default: "0" },
  quantity: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  unit: { type: String, enum: ["komad", "metar", "kg", "pakiranje", "rola"], default: "komad" },
  minimumStock: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  archived: { type: Boolean, default: false },
  movements: [{
    type: { type: String, enum: ["ulaz", "izlaz", "ispravak"], required: true },
    quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
    unitPrice: { type: mongoose.Schema.Types.Decimal128, default: "0" },
    reason: { type: String, default: "" },
    invoiceNumber: { type: String, trim: true, maxlength: 250, default: "" },
    date: { type: Date, default: Date.now },
    referenceType: String,
    referenceId: mongoose.Schema.Types.ObjectId,
  }],
}, { timestamps: true });

materialSchema.index({ code: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model("Material", materialSchema);
