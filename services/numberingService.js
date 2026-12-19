const mongoose = require("mongoose");

const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, default: 0 },
});
const Counter = mongoose.models.Counter || mongoose.model("Counter", CounterSchema);

async function nextNumber(prefix, modelName) {
  const year = new Date().getFullYear();
  const key = `${modelName}:${year}`;
  let counter;
  try {
    counter = await Counter.findByIdAndUpdate(
      key,
      { $inc: { sequence: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await Counter.findByIdAndUpdate(key, { $inc: { sequence: 1 } }, { new: true });
  }
  return `${prefix}-${year}-${String(counter.sequence).padStart(4, "0")}`;
}

module.exports = { nextNumber };
