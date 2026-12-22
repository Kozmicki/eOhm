const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("application name updates the page title and brand without using a cached response", async () => {
  const brand = { textContent: "Elektro Pec-Pec" };
  let fetchOptions;
  const document = {
    title: "Elektro Pec-Pec",
    body: { classList: { contains: (name) => name === "auth-page" }, dataset: {} },
    querySelector: () => null,
    querySelectorAll: (selector) => selector === "[data-app-name]" ? [brand] : [],
  };
  const context = {
    document,
    fetch: async (_url, options) => {
      fetchOptions = options;
      return { ok: true, json: async () => ({ name: "eINSTALACIJE" }) };
    },
  };
  context.window = context;
  context.location = {};
  const source = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  vm.runInNewContext(source, context);
  await new Promise(setImmediate);

  assert.equal(brand.textContent, "eINSTALACIJE");
  assert.equal(document.title, "eINSTALACIJE");
  assert.equal(fetchOptions.cache, "no-store");
});

test("application name is applied to sidebar content loaded after the settings name", async () => {
  const brands = [];
  function fragmentHost() {
    let markup = "";
    return {
      set innerHTML(value) {
        markup = value;
        const brand = { textContent: "Elektro Pec-Pec" };
        brands.push(brand);
      },
      get innerHTML() { return markup; },
    };
  }
  const sidebar = fragmentHost();
  const navbar = fragmentHost();
  const document = {
    title: "",
    body: { classList: { contains: () => false }, dataset: {} },
    querySelector(selector) {
      if (selector === "[data-sidebar]") return sidebar;
      if (selector === "[data-navbar]") return navbar;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "[data-app-name]") return brands;
      return [];
    },
    addEventListener() {},
  };
  const context = {
    document,
    fetch: async (url) => url === "/api/settings/app-name"
      ? { ok: true, json: async () => ({ name: "eINSTALACIJE" }) }
      : { ok: true, text: async () => '<span data-app-name>Elektro Pec-Pec</span>' },
    ErpApi: { get: async () => ({ authenticated: false }) },
    CustomEvent: class {},
  };
  context.window = context;
  context.location = {};
  const source = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  vm.runInNewContext(source, context);
  await new Promise(setImmediate);

  assert.equal(brands.length, 2);
  assert.ok(brands.every((brand) => brand.textContent === "eINSTALACIJE"));
});

test("shared page setup makes modals focusable without overriding an explicit tabindex", async () => {
  const modals = [
    { attributes: {} },
    { attributes: { tabindex: "0" } },
  ].map((modal) => ({
    ...modal,
    setAttribute(name, value) { this.attributes[name] = value; },
  }));
  const document = {
    body: { classList: { contains: () => false }, dataset: {} },
    querySelector: (selector) => selector === "[data-sidebar]" ? {} : null,
    addEventListener() {},
    querySelectorAll: (selector) => {
      if (selector === "[data-app-name]") return [];
      assert.equal(selector, ".modal:not([tabindex])");
      return modals.filter((modal) => !Object.hasOwn(modal.attributes, "tabindex"));
    },
  };
  const source = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  const context = {
    document,
    fetch: async (url) => url === "/api/settings/app-name"
      ? { ok: true, json: async () => ({ name: "Elektro Pec-Pec" }) }
      : { ok: true, text: async () => "" },
  };
  context.location = {};
  context.window = context;
  vm.runInNewContext(source, context);
  await new Promise(setImmediate);

  assert.equal(modals[0].attributes.tabindex, "-1");
  assert.equal(modals[1].attributes.tabindex, "0");
});

test("page description is attached to an accessible info button beside the title", async () => {
  function element() {
    return {
      attributes: {},
      children: [],
      setAttribute(name, value) { this.attributes[name] = value; },
      append(...children) { this.children.push(...children); },
      addEventListener() {},
    };
  }
  const title = {
    replaceChildren(text) { this.text = text; },
    after(info) { this.info = info; },
  };
  const document = {
    body: { classList: { contains: () => false }, dataset: { page: "clients", title: "Klijenti" } },
    querySelector(selector) {
      if (selector === "#page-title") return title;
      if (selector === "[data-sidebar]" || selector === "[data-navbar]") return {};
      return null;
    },
    querySelectorAll: () => [],
    createElement: element,
    createTextNode: (text) => text,
    addEventListener() {},
  };
  const source = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  const context = {
    document,
    fetch: async (url) => url === "/api/settings/app-name"
      ? { ok: true, json: async () => ({ name: "Elektro Pec-Pec" }) }
      : { ok: true, text: async () => "" },
    ErpApi: { get: () => new Promise(() => {}) },
  };
  context.location = {};
  context.window = context;
  vm.runInNewContext(source, context);
  await new Promise(setImmediate);

  const [button, description] = title.info.children;
  assert.equal(title.text, "Klijenti");
  assert.equal(button.type, "button");
  assert.equal(button.attributes["aria-describedby"], description.id);
  assert.equal(description.attributes.role, "tooltip");
  assert.match(description.textContent, /^Središte kontaktnih i identifikacijskih podataka klijenata/);
});
