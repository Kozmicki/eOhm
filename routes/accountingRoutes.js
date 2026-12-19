const express = require("express");
const { z } = require("zod");
const AccountingPeriod = require("../models/AccountingPeriod");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth, requireRole("administrator"));

function periodRange(period) {
  if (!/^\d{4}-\d{2}$/.test(String(period || ""))) {
    throw Object.assign(new Error("Neispravno razdoblje. Odaberite mjesec u obliku GGGG-MM."), { status: 400 });
  }
  const [year, month] = period.split("-").map(Number);
  if (month < 1 || month > 12) throw Object.assign(new Error("Neispravno razdoblje."), { status: 400 });
  return {
    $gte: new Date(year, month - 1, 1),
    $lte: new Date(year, month, 1),
  };
}

const decimalField = z.union([z.number().finite().nonnegative(), z.string().regex(/^\d+(?:[.,]\d{1,2})?$/)]);

const periodSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/),
  regime: z.enum(["stvarni", "pausalni"]),
  manualRevenue: decimalField.optional().default("0"),
  manualExpenses: decimalField.optional().default("0"),
  personalDeduction: decimalField.optional().default("0"),
  incomeTaxRate: decimalField.optional().default("0"),
  surtaxRate: decimalField.optional().default("0"),
  vatOutput: decimalField.optional().default("0"),
  vatInput: decimalField.optional().default("0"),
  pensionContribution: decimalField.optional().default("0"),
  healthContribution: decimalField.optional().default("0"),
  otherContributions: decimalField.optional().default("0"),
  fixedTaxAmount: decimalField.optional().default("0"),
  paidAmount: decimalField.optional().default("0"),
  notes: z.string().max(5000).optional().default(""),
}).strict();

router.get("/summary", async (req, res, next) => {
  try {
    const period = String(req.query.period || "");
    const range = periodRange(period);
    const [payments, expenses] = await Promise.all([
      Payment.find({ date: { $gte: range.$gte, $lt: range.$lte } }),
      Expense.find({ archived: false, date: { $gte: range.$gte, $lt: range.$lte } }),
    ]);
    const revenue = payments.reduce((sum, payment) => sum + toNumber(payment.amount), 0);
    const expenseTotal = expenses.reduce((sum, expense) =>
      sum + (expense.isOwnerDraw ? 0 : toNumber(expense.amount)), 0);
    const categories = {};
    for (const expense of expenses) {
      if (!expense.isOwnerDraw) {
        categories[expense.category] = (categories[expense.category] || 0) + toNumber(expense.amount);
      }
    }
    res.json({
      success: true,
      summary: {
        revenue,
        expenses: expenseTotal,
        result: revenue - expenseTotal,
        paymentCount: payments.length,
        expenseCount: expenses.length,
        categories,
      },
    });
  } catch (error) { next(error); }
});

router.get("/period", async (req, res, next) => {
  try {
    const period = String(req.query.period || "");
    periodRange(period);
    const item = await AccountingPeriod.findOne({ period });
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.put("/period", async (req, res, next) => {
  try {
    const parsed = periodSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Podaci obračuna nisu valjani." });
    for (const [key, value] of Object.entries(parsed.data)) {
      if (typeof value === "string" && value.includes(",")) parsed.data[key] = value.replace(",", ".");
    }
    periodRange(parsed.data.period);
    const item = await AccountingPeriod.findOneAndUpdate(
      { period: parsed.data.period },
      parsed.data,
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, item });
  } catch (error) { next(error); }
});

router.get("/periods", async (req, res, next) => {
  try {
    const items = await AccountingPeriod.find().sort({ period: -1 }).limit(36);
    res.json({ success: true, items });
  } catch (error) { next(error); }
});

module.exports = router;
