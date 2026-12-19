const express = require("express");
const Invoice = require("../models/Invoice");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const Offer = require("../models/Offer");
const WorkOrder = require("../models/WorkOrder");
const ActivityLog = require("../models/ActivityLog");
const { requireAuth } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const [invoices, expenses, activeProjects, openOffers, unpaidInvoices, completedOrders, activities] = await Promise.all([
      Invoice.find({ archived: false, status: { $ne: "storniran" } }),
      Expense.find({ archived: false, isOwnerDraw: { $ne: true } }),
      Project.countDocuments({ archived: false, status: "aktivan" }),
      Offer.countDocuments({ archived: false, status: { $in: ["nacrt", "poslana"] } }),
      Invoice.countDocuments({ archived: false, status: { $in: ["izdan", "djelomično plaćen", "dospio"] } }),
      WorkOrder.countDocuments({ archived: false, status: { $in: ["završen", "predan klijentu"] } }),
      ActivityLog.find().populate("user", "name").sort({ createdAt: -1 }).limit(12),
    ]);

    const revenue = invoices.reduce((sum, invoice) => sum + toNumber(invoice.paidAmount), 0);
    const costs = expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0);
    const monthly = {};
    for (const invoice of invoices) {
      const date = invoice.issueDate || invoice.createdAt;
      if (!date) continue;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      monthly[key] = (monthly[key] || 0) + toNumber(invoice.paidAmount);
    }
    const categories = {};
    for (const expense of expenses) {
      categories[expense.category] = (categories[expense.category] || 0) + toNumber(expense.amount);
    }

    res.json({
      success: true,
      summary: {
        revenue,
        expenses: costs,
        profit: revenue - costs,
        activeProjects,
        openOffers,
        unpaidInvoices,
        completedOrders,
      },
      monthlyRevenue: Object.entries(monthly).sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({ month, amount })),
      expenseCategories: Object.entries(categories).map(([category, amount]) => ({ category, amount })),
      recentActivities: activities,
    });
  } catch (error) { next(error); }
});

module.exports = router;
