require("dotenv").config({
  path: process.env.DOTENV_CONFIG_PATH || undefined,
});

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");
const { doubleCsrf } = require("csrf-csrf");

const { connectDatabase } = require("./config/database");
const { migrateLegacyInvoiceStatuses } = require("./services/invoiceStatusService");
const { createSessionMiddleware } = require("./config/session");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const { requireAuth } = require("./middleware/auth");
const authRoutes = require("./routes/authRoutes");
const offerRoutes = require("./routes/offerRoutes");
const workOrderRoutes = require("./routes/workOrderRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const accountingRoutes = require("./routes/accountingRoutes");
const calculatorRoutes = require("./routes/calculatorRoutes");
const reportRoutes = require("./routes/reportRoutes");
const documentRoutes = require("./routes/documentRoutes");
const pdfRoutes = require("./routes/pdfRoutes");
const clientRoutes = require("./routes/clientRoutes");
const expenseRoutes = require("./routes/expenseRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const supplierRoutes = require("./routes/supplierRoutes");
const materialRoutes = require("./routes/materialRoutes");
const projectRoutes = require("./routes/projectRoutes");
const pageRoutes = require("./routes/pageRoutes");
const { registerResourceRoutes } = require("./routes/resourceRoutes");

const app = express();
const publicDirectory = path.join(__dirname, "public");
const port = process.env.PORT === "0" ? 0 : Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/elektro_erp";
const sessionSecret = process.env.SESSION_SECRET;
const csrfSecret = process.env.CSRF_SECRET;
const jwtSecret = process.env.JWT_SECRET;
const isProduction = process.env.NODE_ENV === "production";

const secrets = [sessionSecret, csrfSecret, jwtSecret];

function inlineScriptHashes(directory) {
  const hashes = new Set();
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const hash of inlineScriptHashes(filePath)) hashes.add(hash);
    } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === ".html") {
      const html = fs.readFileSync(filePath, "utf8");
      for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
        if (/\bsrc\s*=/i.test(match[1]) || !match[2].trim()) continue;
        const digest = crypto.createHash("sha256").update(match[2]).digest("base64");
        hashes.add(`'sha256-${digest}'`);
      }
    }
  }
  return hashes;
}

if (secrets.some((secret) => !secret || secret.length < 32 || secret.startsWith("zamijeni-"))) {
  console.error("Postavite jedinstvene SESSION_SECRET, CSRF_SECRET i JWT_SECRET vrijednosti od najmanje 32 znaka.");
  process.exit(1);
}

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'self'"],
      "img-src": ["'self'", "data:", "blob:"],
      "script-src": ["'self'", "https://cdn.jsdelivr.net", ...inlineScriptHashes(publicDirectory)],
      "style-src": ["'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'"],
      "font-src": ["'self'", "https://cdn.jsdelivr.net", "data:"],
    },
  },
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1200,
  skip: (req) => !["GET", "HEAD"].includes(req.method),
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));
app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skip: (req) => ["GET", "HEAD"].includes(req.method),
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

app.use(createSessionMiddleware({
  mongoUri,
  secret: sessionSecret,
  secure: isProduction,
}));
app.use(cookieParser());

const {
  doubleCsrfProtection,
  generateCsrfToken,
} = doubleCsrf({
  getSecret: () => csrfSecret,
  getSessionIdentifier: (req) => req.session?.id || req.ip,
  cookieName: "elektro.csrf",
  cookieOptions: {
    httpOnly: true,
    sameSite: "strict",
    secure: isProduction,
  },
  ignoredMethods: ["GET", "HEAD", "OPTIONS"],
});

app.use("/api/", doubleCsrfProtection);

app.get("/api/csrf-token", (req, res, next) => {
  req.session.csrfReady = true;
  req.session.save((error) => {
    if (error) return next(error);
    res.json({ token: generateCsrfToken(req, res) });
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/work-orders", workOrderRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/accounting", accountingRoutes);
app.use("/api/calculator", calculatorRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/pdf", pdfRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/projects", projectRoutes);
registerResourceRoutes(app);

app.get("/api/health", (req, res) => {
  const mongoStates = ["odspojen", "spojen", "spajanje", "prekidanje"];
  res.json({
    status: "ok",
    mongodb: {
      status: mongoStates[mongoose.connection.readyState] || "nepoznato",
      connected: mongoose.connection.readyState === 1,
    },
  });
});

app.get("/", (req, res) => {
  if (req.session?.user) {
    const target = req.session.user.role === "radnik" ? "/klijenti" : "/nadzorna-ploca";
    return res.redirect(302, target);
  }
  res.sendFile(path.join(publicDirectory, "index.html"));
});

app.get("/index.html", (req, res) => {
  if (req.session?.user) {
    const target = req.session.user.role === "radnik" ? "/klijenti" : "/nadzorna-ploca";
    return res.redirect(302, target);
  }
  res.redirect(302, "/");
});

app.use(pageRoutes);
app.use(express.static(publicDirectory));

app.use("/api", notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    await connectDatabase(mongoUri);
    console.log("MongoDB povezan.");
    const migratedInvoices = await migrateLegacyInvoiceStatuses();
    if (migratedInvoices) {
      console.log(`U nacrte je vraćeno ${migratedInvoices} računa bez potvrde fiskalizacije.`);
    }
  } catch (error) {
    console.error(`Aplikacija se ne može sigurno pokrenuti: ${error.message}`);
    try {
      await mongoose.disconnect();
    } catch (disconnectError) {
      console.error(`MongoDB veza se nije mogla zatvoriti: ${disconnectError.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const onListening = () => {
    console.log(`eOhm instalacije pokrenute na http://localhost:${server.address().port}`);
    if (process.send) {
      process.send({ type: "server-ready", port: server.address().port });
    }
  };
  const server = process.env.ELECTRON_DESKTOP === "1"
    ? app.listen(port, "127.0.0.1", onListening)
    : app.listen(port, onListening);
}

start();
