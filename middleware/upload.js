const multer = require("multer");
const path = require("path");
const fs = require("fs");

const destination = path.join(__dirname, "..", "public", "uploads");
fs.mkdirSync(destination, { recursive: true });

const upload = multer({
  dest: destination,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter(req, file, cb) {
    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    cb(allowed.includes(file.mimetype) ? null : new Error("Dopušteni su samo JPG, PNG i PDF datoteke."), allowed.includes(file.mimetype));
  },
});

module.exports = { upload };
