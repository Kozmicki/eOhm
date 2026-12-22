const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

function loadDeleteHandler({ material, allocation = null, offer = null, invoice = null, beforeDelete }) {
  const routePath = require.resolve("../routes/materialRoutes");
  const handlers = new Map();
  const calls = { deleteFilter: null };
  const router = {
    use() {},
    get() {},
    put() {},
    patch() {},
    delete() {},
    post(path, ...callbacks) {
      if (path === "/:id/permanent-delete") handlers.set(path, callbacks.at(-1));
    },
  };
  const models = {
    "../models/Material": {
      findById: async () => material,
      findOneAndDelete: async (filter) => {
        calls.deleteFilter = filter;
        if (beforeDelete) beforeDelete(material);
        const conditions = filter.movements.$not.$elemMatch.$or;
        const used = (material.movements || []).some((movement) =>
          !conditions[0].type.$nin.includes(movement.type)
          || (movement.referenceType !== undefined && !conditions[1].referenceType.$nin.includes(movement.referenceType))
          || (movement.referenceId !== undefined && movement.referenceId !== conditions[2].referenceId.$ne));
        if (used) return null;
        return material;
      },
    },
    "../models/StockAllocation": { exists: async () => allocation },
    "../models/Offer": { exists: async () => offer },
    "../models/Invoice": { exists: async () => invoice },
    "../middleware/auth": {
      requireAuth: () => () => {},
      requireRole: () => () => {},
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === routePath) {
      if (request === "express") return { Router: () => router };
      if (models[request]) return models[request];
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  delete require.cache[routePath];
  try {
    require(routePath);
  } finally {
    Module._load = originalLoad;
    delete require.cache[routePath];
  }
  return { handler: handlers.get("/:id/permanent-delete"), calls };
}

async function requestDelete(handler) {
  const response = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({ params: { id: "material-id" } }, response, (error) => { throw error; });
  return response;
}

test("permanently deletes unused material with stock, entries and adjustments", async () => {
  const material = { quantity: "100", movements: [
    { type: "ulaz", quantity: "80" },
    { type: "ispravak", quantity: "20" },
  ] };
  const { handler, calls } = loadDeleteHandler({ material });

  const response = await requestDelete(handler);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.ok(calls.deleteFilter);
});

test("keeps material with usage or document references", async (t) => {
  const cases = [
    { title: "stock exit", material: { quantity: "99", movements: [{ type: "izlaz", quantity: "1" }] } },
    { title: "referenced return", material: { quantity: "100", movements: [{ type: "ulaz", quantity: "1", referenceType: "StockAllocationReturn" }] } },
    { title: "reference id", material: { quantity: "100", movements: [{ type: "ulaz", quantity: "1", referenceId: "document-id" }] } },
    { title: "offer reference", material: { quantity: "0", movements: [] }, offer: { _id: "offer-id" } },
    { title: "invoice reference", material: { quantity: "0", movements: [] }, invoice: { _id: "invoice-id" } },
    { title: "allocation reference", material: { quantity: "0", movements: [] }, allocation: { _id: "allocation-id" } },
  ];

  for (const scenario of cases) {
    await t.test(scenario.title, async () => {
      const { handler, calls } = loadDeleteHandler(scenario);
      const response = await requestDelete(handler);

      assert.equal(response.statusCode, 409);
      assert.equal(calls.deleteFilter, null);
    });
  }
});

test("rejects deletion if usage is recorded after the initial check", async () => {
  const material = { quantity: "100", movements: [{ type: "ulaz", quantity: "100" }] };
  const { handler } = loadDeleteHandler({
    material,
    beforeDelete: (item) => item.movements.push({ type: "izlaz", quantity: "1" }),
  });

  const response = await requestDelete(handler);
  assert.equal(response.statusCode, 409);
});
