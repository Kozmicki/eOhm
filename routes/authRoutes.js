const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const BusinessSettings = require("../models/BusinessSettings");
const { validate } = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const { rateLimit } = require("express-rate-limit");

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Previše pokušaja prijave. Pokušajte ponovno za 15 minuta." },
});

const loginSchema = z.object({
  email: z.string().email("Neispravna e-mail adresa."),
  password: z.string().min(6, "Lozinka mora imati najmanje 6 znakova."),
});

router.get("/status", (req, res) => {
  res.json({ authenticated: Boolean(req.session?.user), user: req.session?.user || null });
});

router.get("/bootstrap-status", async (req, res, next) => {
  try {
    const hasAdministrator = await User.exists({ role: "administrator", active: true });
    res.json({ success: true, hasAdministrator: Boolean(hasAdministrator) });
  } catch (error) {
    next(error);
  }
});

router.post("/login", loginLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;
    const user = await User.findOne({ email: email.toLowerCase(), active: true }).select("+passwordHash");
    if (!user || !(await user.verifyPassword(password))) {
      return res.status(401).json({ success: false, message: "Neispravna e-mail adresa ili lozinka." });
    }
    user.lastLoginAt = new Date();
    await user.save();
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
      req.session.authToken = jwt.sign(
        { sub: user.id, role: user.role },
        process.env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "8h", issuer: "elektro-erp" }
      );
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.json({ success: true, user: req.session.user });
      });
    });
  } catch (error) {
    next(error);
  }
});

router.post("/logout", requireAuth, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("elektro.sid");
    res.json({ success: true });
  });
});

router.post("/bootstrap-admin", async (req, res, next) => {
  try {
    if (await User.exists({ role: "administrator", active: true })) {
      return res.status(409).json({ success: false, message: "Administrator je već inicijaliziran." });
    }
    const schema = z.object({
      name: z.string().min(2).max(120),
      email: z.string().email(),
      password: z.string().min(8),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Provjerite podatke administratora." });
    }
    const user = await User.create({
      ...parsed.data,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      role: "administrator",
    });
    await BusinessSettings.findOneAndUpdate({}, {}, { upsert: true, setDefaultsOnInsert: true });
    res.status(201).json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    next(error);
  }
});

router.get("/me", requireAuth, (req, res) => res.json({ success: true, user: req.session.user }));

module.exports = router;
