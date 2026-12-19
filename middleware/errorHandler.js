function notFoundHandler(req, res, next) {
  res.status(404).json({ success: false, message: "Ruta nije pronađena." });
}

function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    message: status === 500 ? "Dogodila se pogreška poslužitelja." : err.message,
  });
}

module.exports = { notFoundHandler, errorHandler };
