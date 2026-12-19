const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ["ponuda", "radni nalog", "zapisnik pregleda", "zapisnik izvedenih radova", "zapisnik primopredaje", "evidencija mjerenja", "evidencija materijala", "ostalo"], required: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
  project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
  workOrder: { type: mongoose.Schema.Types.ObjectId, ref: "WorkOrder", default: null },
  filePath: { type: String, required: true },
  mimeType: { type: String, default: "application/pdf" },
  size: { type: Number, default: 0 },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Document", documentSchema);
