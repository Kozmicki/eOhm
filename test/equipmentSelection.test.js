const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("equipment prices and selected total follow filtering, edits and archiving", async () => {
  const listeners = {};
  const table = {
    innerHTML: "",
    addEventListener(type, handler) { listeners[`table:${type}`] = handler; },
  };
  const search = {
    value: "",
    addEventListener(type, handler) { listeners[`search:${type}`] = handler; },
  };
  const total = { textContent: "" };
  const form = { addEventListener() {} };
  const nodes = {
    "#table-body": table,
    "#crud-form": form,
    "#search": search,
    "#crud-fields": { innerHTML: "" },
    "#selected-total": total,
  };
  let items = [
    { _id: "a", name: "Bušilica", purchasePrice: { $numberDecimal: "10.25" } },
    { _id: "b", name: "Kliješta", purchasePrice: { $numberDecimal: "2.50" } },
    { _id: "c", name: "Neispravno", purchasePrice: { $numberDecimal: "NaN" } },
    { _id: "d", name: "Besplatno", purchasePrice: { $numberDecimal: "0" } },
  ];
  const storage = new Map();
  const localStorage = {
    getItem: (key) => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, value),
  };
  const context = {
    localStorage,
    document: { querySelector: (selector) => nodes[selector] || null },
    ErpApi: {
      get: async (url) => {
        const query = new URL(url, "http://localhost").searchParams.get("search");
        return { items: query ? items.filter((item) => item.name.includes(query)) : items };
      },
      patch: async (url) => { items = items.filter((item) => !url.includes(`/${item._id}/`)); },
    },
    URLSearchParams,
    Intl,
    confirm: () => true,
    currentUser: { role: "administrator" },
    addEventListener() {},
    setTimeout(callback) { callback(); return 1; },
    clearTimeout() {},
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8"), context);
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), context);
  await new Promise(setImmediate);

  assert.match(table.innerHTML, /10,25/);
  assert.match(table.innerHTML, /2,50/);
  assert.match(table.innerHTML, /data-id="c"[^>]*disabled/);
  assert.doesNotMatch(table.innerHTML, /data-id="d"[^>]*disabled/);
  assert.match(table.innerHTML, /Cijena nije valjana/);
  assert.match(total.textContent, /0,00/);

  const select = (id, checked) => listeners["table:change"]({
    target: { closest: () => ({ dataset: { id }, checked }) },
  });
  select("a", true);
  select("b", true);
  select("d", true);
  assert.match(total.textContent, /12,75/);
  assert.deepEqual(JSON.parse(storage.get("crud-selection:equipment")), ["a", "b", "d"]);

  search.value = "Bušilica";
  listeners["search:input"]();
  await new Promise(setImmediate);
  assert.match(total.textContent, /12,75/);
  assert.match(table.innerHTML, /data-id="a"[^>]*checked/);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);

  items[0].purchasePrice = { $numberDecimal: "20.10" };
  listeners["search:input"]();
  await new Promise(setImmediate);
  assert.match(total.textContent, /22,60/);
  select("a", false);
  assert.match(total.textContent, /2,50/);

  search.value = "";
  listeners["search:input"]();
  await new Promise(setImmediate);
  await listeners["table:click"]({
    target: { closest: (selector) => selector === ".archive" ? { dataset: { id: "b" } } : null },
  });
  await new Promise(setImmediate);
  assert.match(total.textContent, /0,00/);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);
});
