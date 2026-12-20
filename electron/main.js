const { app, BrowserWindow, dialog, shell } = require("electron");
const { fork } = require("child_process");
const fs = require("fs");
const path = require("path");

let mainWindow;
let serverProcess;
let isQuitting = false;

function showStartupError(message) {
  if (isQuitting) return;
  isQuitting = true;
  dialog.showErrorBox("eOhm instalacije", message);
  app.quit();
}

function getEnvironmentFile() {
  return app.isPackaged
    ? path.join(app.getPath("userData"), ".env")
    : path.join(app.getAppPath(), ".env");
}

async function ensureEnvironmentFile() {
  const environmentFile = getEnvironmentFile();
  if (fs.existsSync(environmentFile)) return environmentFile;

  const exampleFile = path.join(app.getAppPath(), "electron", "env.example");
  fs.mkdirSync(path.dirname(environmentFile), { recursive: true });
  fs.copyFileSync(exampleFile, environmentFile);
  const openError = await shell.openPath(environmentFile);
  if (openError) {
    showStartupError(`Konfiguracijska datoteka je stvorena, ali se ne može otvoriti: ${openError}`);
    return null;
  }
  showStartupError(
    `Konfiguracijska datoteka nije pronađena. Otvorite ${environmentFile}, unesite MongoDB URI i jedinstvene tajne vrijednosti od najmanje 32 znaka, zatim ponovno pokrenite aplikaciju.`,
  );
  return null;
}

function createWindow(port) {
  const appOrigin = `http://127.0.0.1:${port}`;
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== appOrigin) {
      event.preventDefault();
      if (url.startsWith("https://") || url.startsWith("http://")) {
        shell.openExternal(url);
      }
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadURL(appOrigin).catch((error) => {
    showStartupError(`Aplikacija se nije mogla učitati: ${error.message}`);
  });
}

function startServer(environmentFile) {
  const storageDirectory = path.join(app.getPath("userData"), "storage");
  serverProcess = fork(path.join(app.getAppPath(), "server.js"), [], {
    cwd: app.isPackaged ? app.getPath("userData") : app.getAppPath(),
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: environmentFile,
      ELECTRON_DESKTOP: "1",
      ELECTRON_RUN_AS_NODE: "1",
      APP_STORAGE_DIRECTORY: storageDirectory,
      PORT: "0",
    },
    execPath: process.execPath,
    execArgv: [],
    stdio: ["ignore", "inherit", "inherit", "ipc"],
  });

  const startupTimeout = setTimeout(() => {
    if (!mainWindow && serverProcess?.connected) {
      showStartupError("Pokretanje poslužitelja traje predugo. Provjerite MongoDB vezu i konfiguraciju pa pokušajte ponovno.");
    }
  }, 60_000);

  serverProcess.once("message", (message) => {
    if (message?.type !== "server-ready") return;
    clearTimeout(startupTimeout);
    createWindow(message.port);
  });

  serverProcess.once("error", (error) => {
    clearTimeout(startupTimeout);
    showStartupError(`Poslužitelj se nije mogao pokrenuti: ${error.message}`);
  });

  serverProcess.once("exit", (code) => {
    clearTimeout(startupTimeout);
    if (!isQuitting) {
      showStartupError(`Poslužitelj je neočekivano završio rad${code === null ? "." : ` (kod ${code}).`}`);
    }
  });
}

app.whenReady().then(async () => {
  const environmentFile = await ensureEnvironmentFile();
  if (environmentFile) startServer(environmentFile);
}).catch((error) => {
  showStartupError(`Aplikacija se nije mogla pokrenuti: ${error.message}`);
});

app.on("window-all-closed", () => app.quit());

app.on("before-quit", () => {
  isQuitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});
