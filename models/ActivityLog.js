const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: mongoose.Schema.Types.ObjectId,
  description: { type: String, default: "" },
  metadata: mongoose.Schema.Types.Mixed,
}, { timestamps: true });

activityLogSchema.index({ createdAt: -1 });
module.exports = mongoose.model("ActivityLog", activityLogSchema);
