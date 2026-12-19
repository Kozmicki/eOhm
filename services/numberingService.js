const mongoose = require("mongoose");

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, default: 0 },
});
const Counter = mongoose.models.Counter || mongoose.model("Counter", CounterSchema);

async function nextNumber(prefix, modelName) {
  const year = new Date().getFullYear();
  const key = `${modelName}:${year}`;
  const counter = await Counter.findByIdAndUpdate(
    key,
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `${prefix}-${year}-${String(counter.sequence).padStart(4, "0")}`;
}

module.exports = { nextNumber };
