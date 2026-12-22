const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

function loadDeleteHandler({ material, allocation = null, offer = null, invoice = null }) {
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
      if (request === "mongoose") {
        return { Types: { Decimal128: class Decimal128 {
          constructor(value) { this.value = value; }
          toString() { return this.value; }
        } } };
      }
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

test("permanently deletes a material with no usage and ignores zero-quantity adjustments", async () => {
  const material = { quantity: "0", movements: [{ quantity: "0" }] };
  const { handler, calls } = loadDeleteHandler({ material });

  const response = await requestDelete(handler);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(calls.deleteFilter.quantity.toString(), "0");
});

test("keeps a material that has stock movement or document references", async (t) => {
  const cases = [
    { title: "non-zero stock movement", material: { quantity: "0", movements: [{ quantity: "1" }] } },
    { title: "offer reference", material: { quantity: "0", movements: [] }, offer: { _id: "offer-id" } },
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
