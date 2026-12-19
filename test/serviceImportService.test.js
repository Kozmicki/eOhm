const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeImportedServices, parseImportedServices } = require("../services/serviceImportService");

test("normalizes Croatian service JSON fields", () => {
  const normalized = normalizeImportedServices([{
    naziv_usluge: "Ugradnja utičnice",
    kategorija: "Elektroinstalacije",
    opis: "Opis usluge",
    jedinica_obracuna: "komad",
    cijena_rada: 35,
    cijena_materijala: 12,
    napomena: "Napomena",
  }]);

  assert.deepEqual(normalized[0], {
    name: "Ugradnja utičnice",
    category: "Elektroinstalacije",
    subcategory: "",
    description: "Opis usluge",
    unit: "komad",
    laborPrice: 35,
    materialPrice: 12,
    note: "Napomena",
    active: undefined,
  });
});

test("accepts valid Croatian service imports", () => {
  const parsed = parseImportedServices([{
    naziv_usluge: "Ugradnja utičnice",
    kategorija: "Elektroinstalacije",
    jedinica_obracuna: "komad",
    cijena_rada: 35,
  }]);

  assert.equal(parsed.success, true);
  assert.equal(parsed.data[0].name, "Ugradnja utičnice");
  assert.equal(parsed.data[0].active, true);
});

test("rejects service prices with more than two decimal places", () => {
  const parsed = parseImportedServices([{
    naziv_usluge: "Usluga",
    kategorija: "Elektroinstalacije",
    jedinica_obracuna: "komad",
    cijena_rada: "12.345",
  }]);

  assert.equal(parsed.success, false);
});

test("normalizes and accepts service subcategories", () => {
  const parsed = parseImportedServices([{
    naziv_usluge: "Ugradnja utičnice",
    kategorija: "Elektroinstalacije",
    podkategorija: "Utičnice i prekidači",
    jedinica_obracuna: "komad",
    cijena_rada: 35,
  }]);

  assert.equal(parsed.success, true);
  assert.equal(parsed.data[0].subcategory, "Utičnice i prekidači");
});
