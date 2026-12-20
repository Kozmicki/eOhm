const path = require("path");

const appDirectory = path.join(__dirname, "..");
const storageDirectory = process.env.APP_STORAGE_DIRECTORY || path.join(appDirectory, "storage");

function getStoredFilePath(filePath) {
  const relativePath = path.relative(storageDirectory, filePath);
  return path.join("storage", relativePath).split(path.sep).join("/");
}

function resolveStoredFilePath(filePath) {
  const storagePrefix = "storage/";
  if (filePath.startsWith(storagePrefix)) {
    return path.join(storageDirectory, filePath.slice(storagePrefix.length));
  }
  return path.join(appDirectory, filePath);
}

module.exports = { getStoredFilePath, resolveStoredFilePath, storageDirectory };
