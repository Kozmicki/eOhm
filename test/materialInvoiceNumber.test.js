const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const Module = require("node:module");
const Material = require("../models/Material");

function materialHandler(path) {
  const routePath = require.resolve("../routes/materialRoutes");
  let handler;
  const router = {
    use() {}, get() {}, put() {}, patch() {}, delete() {},
    post(route, ...callbacks) {
      if (route === path) handler = callbacks.at(-1);
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === routePath) {
      if (request === "express") return { Router: () => router };
      if (request === "../models/Material") {
        return {
          async create(data) {
            const item = new Material(data);
            await item.validate();
            return item.toObject();
          },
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

async function submitMaterial(path, body) {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await materialHandler(path)({ params: { id: "material-id" }, body }, res, (error) => { throw error; });
  return res;
}

test("new material saves initial stock and its supplier invoice as one stock entry", async () => {
  const response = await submitMaterial("/", {
    name: "Kabel", purchasePrice: "2.50", initialQuantity: "100", invoiceNumber: " ABC-12/2026 ",
    quantity: "999", movements: [{ type: "izlaz", quantity: "10" }],
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.item.quantity.toString(), "100");
  assert.equal(response.body.item.movements.length, 1);
  assert.equal(response.body.item.movements[0].type, "ulaz");
  assert.equal(response.body.item.movements[0].quantity.toString(), "100");
  assert.equal(response.body.item.movements[0].unitPrice.toString(), "2.50");
  assert.equal(response.body.item.movements[0].invoiceNumber, "ABC-12/2026");

  const empty = await submitMaterial("/", { name: "Kabel" });
  assert.equal(empty.statusCode, 201);
  assert.equal(empty.body.item.quantity.toString(), "0");
  assert.equal(empty.body.item.movements.length, 0);
});

test("new material rejects an invoice without initial stock or invalid stock inputs", async () => {
  for (const body of [
    { name: "Kabel", invoiceNumber: "A-12" },
    { name: "Kabel", initialQuantity: "-1" },
    { name: "Kabel", initialQuantity: "1.5" },
    { name: "Kabel", initialQuantity: false },
    { name: "Kabel", initialQuantity: "1", invoiceNumber: "x".repeat(251) },
  ]) {
    const response = await submitMaterial("/", body);
    assert.equal(response.statusCode, 400);
  }
});

test("stock entries retain optional alphanumeric supplier invoice numbers", async () => {
  const response = await submitMaterial("/:id/movements", {
    type: "ulaz", quantity: "3", invoiceNumber: "  ABC-12/2026  ",
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.item.movements[0].invoiceNumber, "ABC-12/2026");

  const withoutNumber = await submitMaterial("/:id/movements", { type: "ulaz", quantity: "1" });
  assert.equal(withoutNumber.statusCode, 201);
  assert.equal(withoutNumber.body.item.movements[0].invoiceNumber, "");
});

test("invalid supplier invoice numbers are rejected", async () => {
  for (const body of [
    { type: "ulaz", quantity: "1", invoiceNumber: "x".repeat(251) },
    { type: "ulaz", quantity: "1", invoiceNumber: 123 },
    { type: "izlaz", quantity: "1", invoiceNumber: "ABC" },
  ]) {
    const response = await submitMaterial("/:id/movements", body);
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
  const initialStockFields = { hidden: false, disabled: false };
  const receipts = {
    children: [],
    replaceChildren() { this.children = []; },
    append(child) { this.children.push(child); },
  };
  let config;
  const context = {
    document: {
      querySelector(selector) {
        return { "#movement-form": form, "#movement-invoice-field": field, "#movement-receipts": receipts, "#initial-stock-fields": initialStockFields }[selector] || {};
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
  config.onEdit();
  assert.equal(initialStockFields.hidden, true);
  assert.equal(initialStockFields.disabled, true);
  config.onNew();
  assert.equal(initialStockFields.hidden, false);
  assert.equal(initialStockFields.disabled, false);
});
