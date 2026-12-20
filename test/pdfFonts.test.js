const test = require("node:test");
const assert = require("node:assert/strict");
const PDFDocument = require("pdfkit");
const { createBusinessDocument } = require("../services/pdfService");

test("business PDFs embed a Unicode font for Croatian characters", async () => {
  const document = await createBusinessDocument(
    "Ponuda čžšćđ",
    "PON-TEST",
    { name: "Željko Čavčić", city: "Šibenik" },
    [{ name: "Čišćenje žarulje", quantity: "1", unitPrice: "25.00", lineTotal: "25.00" }],
    { subtotal: "25.00", taxRate: "0", taxAmount: "0", total: "25.00" },
    { businessSnapshot: { name: "Elektro čžšćđ", ownerName: "Željko Čavčić", city: "Šibenik" } }
  );
  const chunks = [];
  const pdf = await new Promise((resolve, reject) => {
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
  });
  const content = pdf.toString("latin1");

  assert.ok(content.startsWith("%PDF-"));
  assert.ok(content.includes("/FontFile2"));
  assert.ok(content.includes("/ToUnicode"));
});

test("offer PDF omits the work description heading when only an item has a description", async () => {
  const text = [];
  const original = PDFDocument.prototype.text;
  PDFDocument.prototype.text = function (value, ...args) {
    text.push(value);
    return original.call(this, value, ...args);
  };
  try {
    const document = await createBusinessDocument(
      "Ponuda", "PON-TEST", { name: "Klijent" },
      [{ name: "Ormar", description: "Opis usluge", quantity: "1", unitPrice: "25", lineTotal: "25" }],
      { subtotal: "25", taxRate: "0", taxAmount: "0", total: "25" },
      { businessSnapshot: { name: "Electron" }, offerDetails: { description: "", notes: "Napomena" } }
    );
    document.resume();
    assert.ok(text.includes("Opis usluge"));
    assert.ok(text.includes("Napomene"));
    assert.ok(!text.includes("Opis radova"));
  } finally {
    PDFDocument.prototype.text = original;
  }
});
