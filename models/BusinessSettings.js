const mongoose = require("mongoose");

const businessSettingsSchema = new mongoose.Schema({
  name: { type: String, default: "Elektro Pec-Pec" },
  ownerName: { type: String, default: "" },
  oib: { type: String, default: "" },
  address: { type: String, default: "" },
  city: { type: String, default: "" },
  postalCode: { type: String, default: "" },
  phone: { type: String, default: "" },
  email: { type: String, default: "" },
  iban: { type: String, default: "" },
  bank: { type: String, default: "" },
  taxStatus: { type: String, enum: ["u sustavu PDV-a", "nije u sustavu PDV-a"], default: "nije u sustavu PDV-a" },
  vatRate: { type: mongoose.Schema.Types.Decimal128, default: "25" },
  logoUrl: { type: String, default: "" },
  logoPath: { type: String, default: "" },
  paymentTerms: { type: String, default: "Plaćanje u roku 8 dana." },
  offerText: { type: String, default: "" },
  invoiceText: { type: String, default: "" },
}, { timestamps: true });

module.exports = mongoose.model("BusinessSettings", businessSettingsSchema);
