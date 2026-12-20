const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("os");
const path = require("path");

process.env.APP_STORAGE_DIRECTORY = path.join(os.tmpdir(), "eohm-electron-storage-test");
const { getStoredFilePath, resolveStoredFilePath } = require("../utils/storage");

test("stored upload paths resolve inside the configured persistent storage directory", () => {
  const uploadedFile = path.join(process.env.APP_STORAGE_DIRECTORY, "documents", "receipt.pdf");
  const storedPath = getStoredFilePath(uploadedFile);

  assert.equal(storedPath, "storage/documents/receipt.pdf");
  assert.equal(resolveStoredFilePath(storedPath), uploadedFile);
});
