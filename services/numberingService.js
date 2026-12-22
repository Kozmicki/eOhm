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
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await Counter.findByIdAndUpdate(key, { $inc: { sequence: 1 } }, { returnDocument: "after" });
  }
  return `${prefix}-${year}-${String(counter.sequence).padStart(4, "0")}`;
}

async function createWithAvailableNumber(prefix, Model, input, session = null) {
  const year = new Date().getFullYear();
  const start = `${prefix}-${year}-`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const query = Model.find({ number: { $regex: `^${start}\\d+$` } }).select("number");
    const records = session ? await query.session(session).lean() : await query.lean();
    const used = new Set(records.map(({ number }) => Number(number.slice(start.length))));
    let sequence = 1;
    while (used.has(sequence)) sequence += 1;
    const number = `${start}${String(sequence).padStart(4, "0")}`;
    try {
      if (session) return (await Model.create([{ ...input, number }], { session }))[0];
      return await Model.create({ ...input, number });
    } catch (error) {
      if (session) throw error;
      if (error.code !== 11000 || !error.keyPattern?.number) throw error;
    }
  }
  throw new Error("Nije moguće dodijeliti jedinstveni broj dokumenta. Pokušajte ponovno.");
}

module.exports = { nextNumber, createWithAvailableNumber };
