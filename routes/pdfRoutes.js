const express = require("express");
const Offer = require("../models/Offer");
const Invoice = require("../models/Invoice");
const WorkOrder = require("../models/WorkOrder");
const { requireAuth } = require("../middleware/auth");
const { createBusinessDocument } = require("../services/pdfService");
const { calculateWorkOrderDocument } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

router.get("/offers/:id", async (req, res, next) => {
  try {
    const item = await Offer.findById(req.params.id).populate("client");
    if (!item) return res.status(404).json({ success: false, message: "Ponuda nije pronađena." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${item.number}.pdf"`);
    const doc = await createBusinessDocument("Ponuda", item.number, item.snapshot?.client || item.client, item.items, item, {
      businessSnapshot: item.snapshot?.business,
      offerDetails: {
        description: item.description,
        executionPeriod: item.executionPeriod,
        paymentTerms: item.paymentTerms,
        notes: item.notes,
      },
      footer: "Ponuda je važeća do navedenog datuma.",
    });
    doc.pipe(res);
  } catch (error) { next(error); }
});

router.get("/invoices/:id", async (req, res, next) => {
  try {
    const item = await Invoice.findById(req.params.id).populate("client");
    if (!item) return res.status(404).json({ success: false, message: "Račun nije pronađen." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${item.number}.pdf"`);
    const doc = await createBusinessDocument("Račun", item.number, item.snapshot?.client || item.client, item.items, item, {
      businessSnapshot: item.snapshot?.business,
      footer: "",
    });
    doc.pipe(res);
  } catch (error) { next(error); }
});

router.get("/work-orders/:id", async (req, res, next) => {
  try {
    const item = await WorkOrder.findById(req.params.id).populate("client").populate("offer", "snapshot");
    if (!item) return res.status(404).json({ success: false, message: "Radni nalog nije pronađen." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${item.number}.pdf"`);
    const totals = calculateWorkOrderDocument(item);
    const doc = await createBusinessDocument("Radni nalog", item.number, item.client, totals.items, totals, {
      businessSnapshot: item.offer?.snapshot?.business,
      footer: item.description || item.notes || "",
    });
    doc.pipe(res);
  } catch (error) { next(error); }
});

module.exports = router;
