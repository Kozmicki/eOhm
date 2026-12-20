const mongoose = require("mongoose");

const stockAllocationSchema = new mongoose.Schema({
  items: [{
    material: { type: mongoose.Schema.Types.ObjectId, ref: "Material", required: true },
    quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
    issued: { type: mongoose.Schema.Types.Decimal128, default: "0" },
    lots: [{
      quantity: { type: mongoose.Schema.Types.Decimal128, required: true },
      unitCost: { type: mongoose.Schema.Types.Decimal128, required: true },
    }],
  }],
  released: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("StockAllocation", stockAllocationSchema);
