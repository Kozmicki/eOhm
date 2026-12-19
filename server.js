require("dotenv").config();

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");
const { doubleCsrf } = require("csrf-csrf");

const { connectDatabase } = require("./config/database");
const { createSessionMiddleware } = require("./config/session");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const { requireAuth } = require("./middleware/auth");
const authRoutes = require("./routes/authRoutes");
const offerRoutes = require("./routes/offerRoutes");
const workOrderRoutes = require("./routes/workOrderRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const calculatorRoutes = require("./routes/calculatorRoutes");
const reportRoutes = require("./routes/reportRoutes");
const documentRoutes = require("./routes/documentRoutes");
const pdfRoutes = require("./routes/pdfRoutes");
const { registerResourceRoutes } = require("./routes/resourceRoutes");

const app = express();
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/elektro_erp";
const sessionSecret = process.env.SESSION_SECRET;
const csrfSecret = process.env.CSRF_SECRET;
const isProduction = process.env.NODE_ENV === "production";

if (!sessionSecret || !csrfSecret) {
  console.error("Nedostaju SESSION_SECRET i/ili CSRF_SECRET u .env datoteci.");
  process.exit(1);
}

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'self'"],
      "img-src": ["'self'", "data:", "blob:"],
      "script-src": ["'self'", "https://cdn.jsdelivr.net"],
      "style-src": ["'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'"],
      "font-src": ["'self'", "https://cdn.jsdelivr.net", "data:"],
    },
  },
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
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
app.use("/api/calculator", calculatorRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/pdf", pdfRoutes);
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

app.use("/uploads", express.static(path.join(__dirname, "public", "uploads")));
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use("/api", notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    await connectDatabase(mongoUri);
    console.log("MongoDB povezan.");
  } catch (error) {
    console.error(`MongoDB nije dostupan: ${error.message}`);
  }

  app.listen(port, () => {
    console.log(`Elektro ERP pokrenut na http://localhost:${port}`);
  });
}

start();
