function notFoundHandler(req, res, next) {
  res.status(404).json({ success: false, message: "Ruta nije pronađena." });
}

function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors).map((item) => item.message).join(" ");
  } else if (err.name === "CastError") {
    status = 400;
    message = "Vrijednost ili identifikator nije valjan.";
  } else if (err.code === 11000) {
    status = 409;
    message = "Zapis s tim jedinstvenim podatkom već postoji.";
  } else if (err.code === "EBADCSRFTOKEN") {
    status = 403;
    message = "Sigurnosni token nije valjan ili je istekao. Osvježite stranicu i pokušajte ponovno.";
  } else if (err.code === "LIMIT_FILE_SIZE") {
    status = 413;
    message = "Datoteka je veća od dopuštenih 10 MB.";
  } else if (err.name === "MulterError" || (status === 500 && err.message?.includes("Dopušteni su samo"))) {
    status = 400;
    message = err.message;
  }

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    message: status === 500 ? "Dogodila se pogreška poslužitelja." : message,
  });
}

module.exports = { notFoundHandler, errorHandler };
