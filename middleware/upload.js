const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { storageDirectory } = require("../utils/storage");

const destination = path.join(storageDirectory, "documents");
fs.mkdirSync(destination, { recursive: true });

const upload = multer({
  dest: destination,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter(req, file, cb) {
    const extensions = new Map([
      ["image/jpeg", [".jpg", ".jpeg"]],
      ["image/png", [".png"]],
      ["application/pdf", [".pdf"]],
    ]);
    const allowedExtensions = extensions.get(file.mimetype) || [];
    const valid = allowedExtensions.includes(path.extname(file.originalname).toLowerCase());
    cb(valid ? null : new Error("Dopušteni su samo JPG, PNG i PDF datoteke."), valid);
  },
});

function verifyFileSignature(file) {
  const buffer = Buffer.alloc(8);
  const descriptor = fs.openSync(file.path, "r");
  try {
    fs.readSync(descriptor, buffer, 0, buffer.length, 0);
  } finally {
    fs.closeSync(descriptor);
  }
  const typeMatches = file.mimetype === "application/pdf"
    ? buffer.subarray(0, 5).toString() === "%PDF-"
    : file.mimetype === "image/png"
      ? buffer.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (!typeMatches) {
    fs.unlinkSync(file.path);
    throw Object.assign(new Error("Sadržaj datoteke ne odgovara deklariranoj vrsti."), { status: 400 });
  }
}

module.exports = { upload, verifyFileSignature };
