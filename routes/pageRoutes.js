const express = require("express");
const path = require("path");

const router = express.Router();
const pagesDirectory = path.join(__dirname, "..", "public", "pages");
const pages = {
  "/nadzorna-ploca": "dashboard.html",
  "/klijenti": "clients.html",
  "/ponude": "offers.html",
  "/radni-nalozi": "work-orders.html",
  "/cjenik-usluga": "services.html",
  "/projekti": "projects.html",
  "/racuni": "invoices.html",
  "/materijal-i-skladiste": "materials.html",
  "/dobavljaci": "suppliers.html",
  "/troskovi": "expenses.html",
  "/alat-i-oprema": "equipment.html",
  "/dokumentacija": "documents.html",
  "/izvjestaji": "reports.html",
  "/kalkulator-isplativosti": "calculator.html",
  "/postavke": "settings.html",
  "/pomoc": "help.html",
  "/knjigovodstvo": "accounting.html",
};

function redirectTo(url) {
  return (req, res) => {
    const queryIndex = req.originalUrl.indexOf("?");
    const query = queryIndex < 0 ? "" : req.originalUrl.slice(queryIndex);
    res.redirect(302, `${url}${query}`);
  };
}

for (const [url, file] of Object.entries(pages)) {
  router.get(url, (req, res) => res.sendFile(path.join(pagesDirectory, file)));
  router.get(`/pages/${file}`, redirectTo(url));
}
router.get("/index.html", redirectTo("/"));

module.exports = router;
