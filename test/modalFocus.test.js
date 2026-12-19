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
