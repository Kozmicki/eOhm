const mongoose = require("mongoose");

const supplierSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  oib: { type: String, trim: true, default: "" },
  address: { type: String, default: "" },
  postalCode: { type: String, trim: true, default: "" },
  city: { type: String, trim: true, default: "" },
  country: { type: String, trim: true, default: "Hrvatska" },
  contact: { type: String, default: "" },
  phone: { type: String, default: "" },
  mobile: { type: String, default: "" },
  email: { type: String, lowercase: true, trim: true, default: "" },
  website: { type: String, trim: true, default: "" },
  iban: { type: String, trim: true, uppercase: true, default: "" },
  bank: { type: String, trim: true, default: "" },
  swift: { type: String, trim: true, uppercase: true, default: "" },
  taxStatus: { type: String, enum: ["u sustavu PDV-a", "nije u sustavu PDV-a", ""], default: "" },
  paymentTerms: { type: String, trim: true, default: "" },
  deliveryTerms: { type: String, trim: true, default: "" },
  category: { type: String, trim: true, default: "" },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Supplier", supplierSchema);
