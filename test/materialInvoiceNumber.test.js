const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const Module = require("node:module");
const Material = require("../models/Material");

function movementHandler() {
  const routePath = require.resolve("../routes/materialRoutes");
  let handler;
  const router = {
    use() {}, get() {}, put() {}, patch() {}, delete() {},
    post(path, ...callbacks) {
      if (path === "/:id/movements") handler = callbacks.at(-1);
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === routePath) {
      if (request === "express") return { Router: () => router };
      if (request === "../models/Material") {
        return {
          async findOneAndUpdate(_filter, update) {
            const item = new Material({ name: "Kabel", movements: [update.$push.movements] });
            await item.validate();
            return item.toObject();
          },
        };
      }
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
  return handler;
}

async function submitMovement(body) {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await movementHandler()({ params: { id: "material-id" }, body }, res, (error) => { throw error; });
  return res;
}

test("stock entries retain optional alphanumeric supplier invoice numbers", async () => {
  const response = await submitMovement({
    type: "ulaz", quantity: "3", invoiceNumber: "  ABC-12/2026  ",
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.item.movements[0].invoiceNumber, "ABC-12/2026");

  const withoutNumber = await submitMovement({ type: "ulaz", quantity: "1" });
  assert.equal(withoutNumber.statusCode, 201);
  assert.equal(withoutNumber.body.item.movements[0].invoiceNumber, "");
});

test("invalid supplier invoice numbers are rejected", async () => {
  for (const body of [
    { type: "ulaz", quantity: "1", invoiceNumber: "x".repeat(251) },
    { type: "ulaz", quantity: "1", invoiceNumber: 123 },
    { type: "izlaz", quantity: "1", invoiceNumber: "ABC" },
  ]) {
    const response = await submitMovement(body);
    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Broj računa dobavljača/);
  }
});

test("stock entry form shows supplier invoice input and safely displays previous entries", async () => {
  const listeners = {};
  const form = {
    elements: {
      type: { value: "ulaz", addEventListener(name, callback) { listeners[name] = callback; } },
      invoiceNumber: { value: "", disabled: false },
      material: { value: "" },
      unitPrice: { value: "" },
    },
    reset() { this.elements.type.value = "ulaz"; this.elements.invoiceNumber.value = ""; },
    addEventListener() {},
  };
  const field = { hidden: false };
  const receipts = {
    children: [],
    replaceChildren() { this.children = []; },
    append(child) { this.children.push(child); },
  };
  let config;
  const context = {
    document: {
      querySelector(selector) {
        return { "#movement-form": form, "#movement-invoice-field": field, "#movement-receipts": receipts }[selector] || {};
      },
      createElement: () => ({}),
    },
    bootstrap: { Modal: { getOrCreateInstance: () => ({ show() {}, hide() {} }) } },
    initCrud(value) { config = value; },
  };
  const html = fs.readFileSync(require.resolve("../public/pages/materials.html"), "utf8");
  const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(script, context);

  await config.onAction("movement", {
    _id: "material-id", unit: "metar", movements: [
      { type: "ulaz", quantity: { $numberDecimal: "3" }, invoiceNumber: "<ABC>/12", date: "2026-01-01" },
      { type: "izlaz", quantity: "1" },
      { type: "ulaz", quantity: "2" },
    ],
  });
  assert.equal(field.hidden, false);
  assert.equal(form.elements.invoiceNumber.disabled, false);
  assert.equal(receipts.children.length, 2);
  assert.match(receipts.children[0].textContent, /Račun: nije unesen/);
  assert.match(receipts.children[1].textContent, /<ABC>\/12/);
  form.elements.type.value = "izlaz";
  listeners.change();
  assert.equal(field.hidden, true);
  assert.equal(form.elements.invoiceNumber.disabled, true);
});
