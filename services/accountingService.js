const AccountingPeriod = require("../models/AccountingPeriod");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const { toNumber } = require("./calculationService");
const calculateAccountingLiability = require("../public/js/accounting-calculation");

function periodRange(period) {
  if (!/^\d{4}-\d{2}$/.test(String(period || ""))) {
    throw Object.assign(new Error("Neispravno razdoblje. Odaberite mjesec u obliku GGGG-MM."), { status: 400 });
  }
  const [year, month] = period.split("-").map(Number);
  if (month < 1 || month > 12) throw Object.assign(new Error("Neispravno razdoblje."), { status: 400 });
  return { $gte: new Date(year, month - 1, 1), $lte: new Date(year, month, 1) };
}

async function estimatedLiabilities(from, to) {
  const filter = {};
  if (from) filter.$gte = new Date(from).toISOString().slice(0, 7);
  if (to) filter.$lte = new Date(to).toISOString().slice(0, 7);
  const periods = await AccountingPeriod.find(Object.keys(filter).length ? { period: filter } : {}).sort({ period: 1 });
  if (!periods.length) return [];
  const first = periodRange(periods[0].period);
  const last = periodRange(periods[periods.length - 1].period);
  const range = { $gte: first.$gte, $lt: last.$lte };
  const [payments, expenses] = await Promise.all([
    Payment.find({ date: range }),
    Expense.find({ archived: false, date: range }),
  ]);
  const summaries = new Map(periods.map((item) => [item.period, { revenue: 0, expenses: 0 }]));
  const monthOf = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  for (const payment of payments) {
    const summary = summaries.get(monthOf(payment.date));
    if (summary) summary.revenue += toNumber(payment.amount);
  }
  for (const expense of expenses) {
    const summary = summaries.get(monthOf(expense.date));
    if (summary && !expense.isOwnerDraw) summary.expenses += toNumber(expense.amount);
  }
  return periods.map((item) => ({
    period: item.period,
    amount: Number(calculateAccountingLiability(summaries.get(item.period), item).total.toFixed(2)),
  }));
}

module.exports = { periodRange, estimatedLiabilities };
