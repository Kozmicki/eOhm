const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("shared page setup makes modals focusable without overriding an explicit tabindex", () => {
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
    querySelectorAll: (selector) => {
      assert.equal(selector, ".modal:not([tabindex])");
      return modals.filter((modal) => !Object.hasOwn(modal.attributes, "tabindex"));
    },
  };
  const source = fs.readFileSync(require.resolve("../public/js/main.js"), "utf8");
  vm.runInNewContext(source, { document, fetch: () => new Promise(() => {}) });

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
    body: { classList: { contains: () => false }, dataset: { page: "projects", title: "Projekti" } },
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
  vm.runInNewContext(source, {
    document,
    fetch: async () => ({ text: async () => "" }),
    ErpApi: { get: () => new Promise(() => {}) },
  });
  await new Promise(setImmediate);

  const [button, description] = title.info.children;
  assert.equal(title.text, "Projekti");
  assert.equal(button.type, "button");
  assert.equal(button.attributes["aria-describedby"], description.id);
  assert.equal(description.attributes.role, "tooltip");
  assert.match(description.textContent, /^Jedinstveni okvir za praćenje većeg posla/);
});
