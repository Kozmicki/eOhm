const Invoice = require("../models/Invoice");
const { toCents } = require("./calculationService");

function calculatePaymentStatus(paidAmount, total, dueDate, now = new Date()) {
  const paid = toCents(paidAmount);
  const amountDue = toCents(total);
  if (amountDue > 0n && paid >= amountDue) return "plaćen";
  if (dueDate && new Date(dueDate).getTime() < new Date(now).getTime()) return "dospio";
  if (paid > 0n) return "djelomično plaćen";
  return "neplaćen";
}

async function migrateLegacyInvoiceStatuses() {
  const legacyStatuses = ["izdan", "djelomično plaćen", "plaćen", "dospio"];
  const result = await Invoice.collection.updateMany(
    {
      $or: [
        { status: { $in: legacyStatuses } },
        { fiscalized: true },
        { eracunReady: true },
      ],
    },
    [
      {
        $set: {
          status: { $cond: [{ $eq: ["$status", "storniran"] }, "storniran", "nacrt"] },
          paymentStatus: {
            $switch: {
              branches: [
                {
                  case: {
                    $and: [
                      {
                        $gt: [
                          { $convert: { input: "$total", to: "decimal", onError: 0, onNull: 0 } },
                          0,
                        ],
                      },
                      {
                        $gte: [
                          { $convert: { input: "$paidAmount", to: "decimal", onError: 0, onNull: 0 } },
                          { $convert: { input: "$total", to: "decimal", onError: 0, onNull: 0 } },
                        ],
                      },
                    ],
                  },
                  then: "plaćen",
                },
                {
                  case: {
                    $and: [
                      {
                        $gt: [
                          { $convert: { input: "$total", to: "decimal", onError: 0, onNull: 0 } },
                          0,
                        ],
                      },
                      { $ne: [{ $ifNull: ["$dueDate", null] }, null] },
                      { $lt: ["$dueDate", "$$NOW"] },
                      {
                        $lt: [
                          { $convert: { input: "$paidAmount", to: "decimal", onError: 0, onNull: 0 } },
                          { $convert: { input: "$total", to: "decimal", onError: 0, onNull: 0 } },
                        ],
                      },
                    ],
                  },
                  then: "dospio",
                },
                {
                  case: {
                    $gt: [
                      { $convert: { input: "$paidAmount", to: "decimal", onError: 0, onNull: 0 } },
                      0,
                    ],
                  },
                  then: "djelomično plaćen",
                },
              ],
              default: "neplaćen",
            },
          },
          externalResponses: { $ifNull: ["$externalResponses", []] },
        },
      },
      { $unset: ["fiscalized", "eracunReady"] },
    ]
  );
  return result.modifiedCount;
}

module.exports = { calculatePaymentStatus, migrateLegacyInvoiceStatuses };
