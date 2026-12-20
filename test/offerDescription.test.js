const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("offer description is taken from the offer field, not a line item", () => {
  const html = fs.readFileSync(require.resolve("../public/pages/offers.html"), "utf8");
  const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const description = { value: "" };
  const items = [{ name: "Ormar", description: "Opis usluge" }];
  let config;
  const document = {
    querySelector(selector) {
      if (selector === "#crud-fields") {
        return { querySelector: () => description };
      }
      return { addEventListener() {} };
    },
  };
  vm.runInNewContext(script, {
    document,
    bootstrap: { Modal: { getOrCreateInstance: () => ({}) } },
    initLineItems: () => ({ getItems: () => items }),
    initCrud: (value) => { config = value; },
  });

  const body = config.transform({ description: "Opis usluge" });
  assert.equal(body.description, "");
  assert.equal(body.items, items);
  description.value = "Radovi na instalaciji";
  assert.equal(config.transform({ description: "Opis usluge" }).description, "Radovi na instalaciji");
});
