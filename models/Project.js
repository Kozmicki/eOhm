const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
  location: { type: String, default: "" },
  description: { type: String, default: "" },
  startDate: Date,
  endDate: Date,
  budget: { type: mongoose.Schema.Types.Decimal128, default: "0" },
  offers: [{ type: mongoose.Schema.Types.ObjectId, ref: "Offer" }],
  workOrders: [{ type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder" }],
  invoices: [{ type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }],
  status: { type: String, enum: ["planiran", "aktivan", "na čekanju", "završen", "storniran"], default: "planiran", index: true },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Project", projectSchema);
