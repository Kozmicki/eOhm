const { z } = require("zod");

const priceSchema = z.union([
  z.number().finite().nonnegative().superRefine((value, ctx) => {
    if (Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) {
      ctx.addIssue({ code: "custom", message: "Cijena mora imati najviše dvije decimale." });
    }
  }),
  z.string().trim().regex(/^(?:0|[1-9]\d*)(?:[.,]\d{1,2})?$/, "Cijena mora imati najviše dvije decimale."),
]);

const importedServiceSchema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100),
  subcategory: z.string().trim().max(100).optional().default(""),
  description: z.string().optional().default(""),
  unit: z.enum(["komad", "metar", "kvadratni metar", "sat", "komplet", "paušal"]),
  laborPrice: priceSchema,
  materialPrice: priceSchema.optional().default("0"),
  note: z.string().optional().default(""),
  active: z.boolean().optional().default(true),
}).strict();

function normalizeImportedServices(payload) {
  if (!Array.isArray(payload)) return null;
  return payload.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const get = (...keys) => keys.find((key) => item[key] !== undefined) !== undefined
      ? item[keys.find((key) => item[key] !== undefined)]
      : undefined;
    const normalizePrice = (value) => typeof value === "string" ? value.replace(",", ".") : value;
    const active = get("active", "aktivna");
    return {
      name: get("name", "naziv_usluge"),
      category: get("category", "kategorija"),
      subcategory: get("subcategory", "podkategorija") || "",
      description: get("description", "opis"),
      unit: get("unit", "jedinica_obracuna"),
      laborPrice: normalizePrice(get("laborPrice", "cijena_rada")),
      materialPrice: normalizePrice(get("materialPrice", "cijena_materijala")),
      note: get("note", "napomena"),
      active: typeof active === "string"
        ? ["true", "da", "1"].includes(active.trim().toLowerCase())
        : active,
    };
  });
}

function parseImportedServices(payload) {
  const normalized = normalizeImportedServices(payload);
  if (!normalized) {
    return z.array(importedServiceSchema).safeParse(null);
  }
  return z.array(importedServiceSchema).min(1).max(1000).safeParse(normalized);
}

module.exports = { normalizeImportedServices, parseImportedServices };
