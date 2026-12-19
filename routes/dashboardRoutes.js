const express = require("express");
const Invoice = require("../models/Invoice");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const Offer = require("../models/Offer");
const WorkOrder = require("../models/WorkOrder");
const ActivityLog = require("../models/ActivityLog");
const Payment = require("../models/Payment");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toNumber } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("administrator", "manager"));

router.get("/", async (req, res, next) => {
  try {
    await Invoice.updateMany(
      {
        archived: false,
        status: { $nin: ["odbijen", "storniran"] },
        paymentStatus: { $in: ["neplaćen", "djelomično plaćen"] },
        dueDate: { $lt: new Date() },
      },
      { $set: { paymentStatus: "dospio" } }
    );
    const now = new Date();
    const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const [invoices, expenses, activeProjects, openOffers, unpaidInvoices, completedOrders, activities, payments, deadlines] = await Promise.all([
      Invoice.find({ archived: false, status: { $nin: ["odbijen", "storniran"] } }),
      Expense.find({ archived: false, isOwnerDraw: { $ne: true } }),
      Project.countDocuments({ archived: false, status: "aktivan" }),
      Offer.countDocuments({ archived: false, status: { $in: ["nacrt", "poslana"] } }),
      Invoice.countDocuments({
        archived: false,
        status: { $nin: ["odbijen", "storniran"] },
        paymentStatus: { $in: ["neplaćen", "djelomično plaćen", "dospio"] },
      }),
      WorkOrder.countDocuments({ archived: false, status: { $in: ["završen", "predan klijentu"] } }),
      ActivityLog.find().populate("user", "name").sort({ createdAt: -1 }).limit(12),
      Payment.find({ date: { $gte: twelveMonthsAgo } }).sort({ date: 1 }),
      Promise.all([
        WorkOrder.find({ archived: false, status: { $in: ["novi", "planiran", "u tijeku"] }, plannedEnd: { $gte: now } }).populate("client", "name").select("number plannedEnd client").limit(15),
        Invoice.find({
          archived: false,
          status: { $nin: ["odbijen", "storniran"] },
          paymentStatus: { $in: ["neplaćen", "djelomično plaćen", "dospio"] },
          dueDate: { $gte: now },
        }).populate("client", "name").select("number dueDate client").limit(15),
        Offer.find({ archived: false, status: { $in: ["nacrt", "poslana"] }, validUntil: { $gte: now } }).populate("client", "name").select("number validUntil client").limit(15),
      ]),
    ]);

    const revenue = invoices.reduce((sum, invoice) => sum + toNumber(invoice.paidAmount), 0);
    const costs = expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0);
    const monthly = new Map();
    for (let index = 0; index < 12; index += 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      monthly.set(key, 0);
    }
    for (const payment of payments) {
      const key = `${payment.date.getFullYear()}-${String(payment.date.getMonth() + 1).padStart(2, "0")}`;
      if (monthly.has(key)) monthly.set(key, monthly.get(key) + toNumber(payment.amount));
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
      monthlyRevenue: [...monthly.entries()].map(([month, amount]) => ({ month, amount })),
      expenseCategories: Object.entries(categories).map(([category, amount]) => ({ category, amount })),
      recentActivities: activities,
      upcomingDeadlines: [
        ...deadlines[0].map((item) => ({ number: item.number, date: item.plannedEnd, client: item.client?.name, type: "Radni nalog" })),
        ...deadlines[1].map((item) => ({ number: item.number, date: item.dueDate, client: item.client?.name, type: "Dospijeće računa" })),
        ...deadlines[2].map((item) => ({ number: item.number, date: item.validUntil, client: item.client?.name, type: "Rok ponude" })),
      ].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 12),
    });
  } catch (error) { next(error); }
});

module.exports = router;
