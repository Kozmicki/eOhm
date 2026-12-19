const mongoose = require("mongoose");

const supplierSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  oib: { type: String, trim: true, default: "" },
  address: { type: String, default: "" },
  contact: { type: String, default: "" },
  phone: { type: String, default: "" },
  email: { type: String, lowercase: true, trim: true, default: "" },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Supplier", supplierSchema);
