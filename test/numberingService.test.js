const test = require("node:test");
const assert = require("node:assert/strict");
const { createWithAvailableNumber } = require("../services/numberingService");

function fakeModel(initial = []) {
  const records = [...initial];
  return {
    records,
    find({ number }) {
      const regex = new RegExp(number.$regex);
      return { select: () => ({ lean: async () => records.filter((item) => regex.test(item.number)).map((item) => ({ ...item })) }) };
    },
    async create(item) {
      if (records.some((record) => record.number === item.number)) {
        throw Object.assign(new Error("duplicate number"), { code: 11000, keyPattern: { number: 1 } });
      }
      records.push(item);
      return item;
    },
  };
}

test("numbering fills the lowest gap and keeps archived numbers reserved", async () => {
  const year = new Date().getFullYear();
  const model = fakeModel([
    { number: `RAC-${year}-0001` },
    { number: `RAC-${year}-0003`, archived: true },
    { number: `RAC-${year - 1}-0002` },
  ]);
  assert.equal((await createWithAvailableNumber("RAC", model, {})).number, `RAC-${year}-0002`);
  assert.equal((await createWithAvailableNumber("RAC", model, {})).number, `RAC-${year}-0004`);
});

test("concurrent creation retries a number collision", async () => {
  const year = new Date().getFullYear();
  const model = fakeModel();
  const records = await Promise.all(Array.from({ length: 5 }, () => createWithAvailableNumber("RN", model, {})));
  assert.deepEqual(records.map((item) => item.number).sort(), [1, 2, 3, 4, 5].map((n) => `RN-${year}-000${n}`));
});

test("numbering does not hide unrelated database errors", async () => {
  const model = fakeModel();
  model.create = async () => { throw Object.assign(new Error("duplicate field"), { code: 11000, keyPattern: { other: 1 } }); };
  await assert.rejects(createWithAvailableNumber("RN", model, {}), /duplicate field/);
});
