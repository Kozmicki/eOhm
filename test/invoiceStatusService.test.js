const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Invoice = require("../models/Invoice");
const { calculatePaymentStatus } = require("../services/invoiceStatusService");

test("payment status reflects full, partial, unpaid, and overdue internal payments", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  const yesterday = new Date("2026-12-18T12:00:00Z");
  const tomorrow = new Date("2026-12-20T12:00:00Z");

  assert.equal(calculatePaymentStatus("100", "100", yesterday, now), "plaćen");
  assert.equal(calculatePaymentStatus("25", "100", tomorrow, now), "djelomično plaćen");
  assert.equal(calculatePaymentStatus("25", "100", yesterday, now), "dospio");
  assert.equal(calculatePaymentStatus("0", "100", tomorrow, now), "neplaćen");
});

test("invoice schema accepts explicit document states and requires stored service responses", async () => {
  const base = {
    number: "RAC-TEST",
    client: new mongoose.Types.ObjectId(),
    dueDate: new Date("2026-12-31T00:00:00Z"),
    total: "10.00",
  };
  const documentStates = [
    "nacrt",
    "spreman_za_izdavanje",
    "poslan_na_fiskalizaciju",
    "fiskaliziran",
    "odbijen",
    "storniran",
  ];

  for (const status of documentStates) {
    await assert.doesNotReject(() => new Invoice({ ...base, status }).validate());
  }
  await assert.rejects(
    new Invoice({ ...base, status: "izdan" }).validate(),
    (error) => Boolean(error.errors.status)
  );

  const missingResponse = new Invoice({
    ...base,
    externalResponses: [{
      provider: "Testni servis",
      operation: "fiskalizacija_izdavanja",
      receivedAt: new Date(),
    }],
  });
  await assert.rejects(missingResponse.validate(), (error) => Boolean(error.errors["externalResponses.0.response"]));
});
