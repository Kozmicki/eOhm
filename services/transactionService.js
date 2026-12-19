const mongoose = require("mongoose");

function isTransactionsUnsupported(error) {
  return error.code === 20
    || error.code === 303
    || error.message?.includes("Transaction numbers are only allowed")
    || error.message?.includes("replica set member or mongos")
    || error.message?.includes("does not support retryable writes");
}

async function withTransactionFallback(transactionalWork, fallbackWork) {
  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await transactionalWork(session);
      });
      return result;
    } catch (error) {
      if (!isTransactionsUnsupported(error)) throw error;
      return fallbackWork();
    }
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransactionFallback };
