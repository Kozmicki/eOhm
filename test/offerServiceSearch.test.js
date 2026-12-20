const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function createElement(tag) {
  const node = {
    tag,
    children: [],
    dataset: {},
    listeners: {},
    className: "",
    value: "",
    append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } },
    prepend(child) { child.parent = this; this.children.unshift(child); },
    replaceChildren(...children) { this.children = []; this.append(...children); },
    add(child) { this.append(child); },
    setAttribute() {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    closest(selector) {
      if (selector === ".line-item-row" && this.className.split(" ").includes("line-item-row")) return this;
      if (selector === "[data-service-id]" && this.dataset.serviceId) return this;
      return this.parent?.closest(selector) || null;
    },
    querySelectorAll(selector) {
      const found = [];
      for (const child of this.children) {
        if (selector.startsWith(".") && child.className.split(" ").includes(selector.slice(1))) found.push(child);
        else if (selector.startsWith('[name="') && child.name === selector.slice(7, -2)) found.push(child);
        found.push(...child.querySelectorAll(selector));
      }
      return found;
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    focus() {},
    remove() { this.parent.children = this.parent.children.filter((child) => child !== this); },
    get options() { return this.children; },
    get lastElementChild() { return this.children.at(-1); },
  };
  return node;
}

test("offer search retrieves all catalogue matches, including those outside the initial list", async () => {
  const container = createElement("div");
  const list = createElement("div");
  const addButton = createElement("button");
  container.querySelector = (selector) => selector === "[data-items-list]" ? list : addButton;
  const matching = Array.from({ length: 12 }, (_, index) => ({
    _id: String(index),
    name: `Ormar ${index}`,
    description: `Opis ${index}`,
    category: "Razvodni ormari",
    unit: "komad",
    laborPrice: "25",
  }));
  const urls = [];
  const context = {
    document: { getElementById: () => container, createElement },
    ErpApi: { get: async (url) => {
      urls.push(url);
      return { items: new URL(url, "http://localhost").searchParams.has("search") ? matching : [] };
    } },
    Option: function Option(text, value) { const option = createElement("option"); option.textContent = text; option.value = value; return option; },
    URLSearchParams,
    setTimeout,
    clearTimeout,
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/line-items.js"), "utf8"), context);
  const lines = context.initLineItems("offer-items", { catalogueSearch: true });
  await new Promise(setImmediate);
  lines.addRow();
  const row = list.children[0];
  const search = row.querySelector(".service-search");
  search.value = "ormar";
  search.listeners.input();
  await new Promise((resolve) => setTimeout(resolve, 200));

  assert.equal(urls[0], "/api/services?archived=false");
  assert.match(urls[1], /search=ormar/);
  const results = row.querySelector(".service-search-results");
  assert.equal(results.children.length, 12);
  results.listeners.click({ target: results.children[11] });
  const items = lines.getItems();
  assert.equal(items.length, 1);
  assert.equal(items[0].service, "11");
  assert.equal(items[0].name, "Ormar 11");
  assert.equal(items[0].description, "Opis 11");
  assert.equal(items[0].category, "Razvodni ormari");
  assert.equal(items[0].unitPrice, "25");
  assert.equal(list.children.length, 2);
});
