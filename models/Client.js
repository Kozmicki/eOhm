const mongoose = require("mongoose");

const clientSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, index: true },
  type: { type: String, enum: ["fizička osoba", "tvrtka"], default: "fizička osoba" },
  oib: { type: String, trim: true, default: "" },
  address: { type: String, trim: true, default: "" },
  city: { type: String, trim: true, default: "" },
  postalCode: { type: String, trim: true, default: "" },
  phone: { type: String, trim: true, default: "" },
  email: { type: String, trim: true, lowercase: true, default: "" },
  notes: { type: String, default: "" },
  archived: { type: Boolean, default: false, index: true },
}, { timestamps: true });

clientSchema.index({ name: "text", email: "text", oib: "text" });
module.exports = mongoose.model("Client", clientSchema);
