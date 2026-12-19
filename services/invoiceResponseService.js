const { z } = require("zod");
const Invoice = require("../models/Invoice");

const responseSchema = z.object({
  provider: z.string().trim().min(1).max(120),
  operation: z.enum([
    "fiskalizacija_izdavanja",
    "fiskalizacija_zaprimanja",
    "eracun_izdavanje",
    "eracun_zaprimanje",
    "eizvjestavanje",
  ]),
  receivedAt: z.date(),
  identifiers: z.record(z.string(), z.unknown()).default({}),
  errorMessage: z.string().default(""),
  response: z.unknown().refine((value) => value !== undefined, "Nedostaje izvorni odgovor servisa."),
  outcome: z.enum(["pending", "accepted", "rejected"]).optional(),
});

async function recordExternalResponse(invoiceId, response) {
  const parsed = responseSchema.parse(response);
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) throw Object.assign(new Error("Račun nije pronađen."), { status: 404 });

  invoice.externalResponses.push({
    provider: parsed.provider,
    operation: parsed.operation,
    receivedAt: parsed.receivedAt,
    identifiers: parsed.identifiers,
    errorMessage: parsed.errorMessage,
    response: parsed.response,
    outcome: parsed.outcome,
  });

  if (parsed.operation === "fiskalizacija_izdavanja") {
    const statusByOutcome = {
      pending: "poslan_na_fiskalizaciju",
      accepted: "fiskaliziran",
      rejected: "odbijen",
    };
    if (parsed.outcome && ["spreman_za_izdavanje", "poslan_na_fiskalizaciju"].includes(invoice.status)) {
      invoice.status = statusByOutcome[parsed.outcome];
    }
  }

  await invoice.save();
  return invoice;
}

module.exports = { recordExternalResponse };
