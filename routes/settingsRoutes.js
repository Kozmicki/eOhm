const express = require("express");
const bcrypt = require("bcryptjs");
const BusinessSettings = require("../models/BusinessSettings");
const User = require("../models/User");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    let settings = await BusinessSettings.findOne();
    if (!settings) settings = await BusinessSettings.create({});
    res.json({ success: true, settings });
  } catch (error) { next(error); }
});

router.put("/", requireRole("administrator"), async (req, res, next) => {
  try {
    const settings = await BusinessSettings.findOneAndUpdate({}, req.body, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    res.json({ success: true, settings });
  } catch (error) { next(error); }
});

router.get("/users", requireRole("administrator"), async (req, res, next) => {
  try {
    const users = await User.find().sort({ name: 1 });
    res.json({ success: true, users });
  } catch (error) { next(error); }
});

router.post("/users", requireRole("administrator"), async (req, res, next) => {
  try {
    if (!req.body.name || !req.body.email || !req.body.password || req.body.password.length < 8) {
      return res.status(400).json({ success: false, message: "Ime, e-mail i lozinka od najmanje 8 znakova su obavezni." });
    }
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await User.create({ name: req.body.name, email: req.body.email, passwordHash, role: req.body.role || "radnik", active: req.body.active !== false });
    res.status(201).json({ success: true, user });
  } catch (error) { next(error); }
});

router.put("/users/:id", requireRole("administrator"), async (req, res, next) => {
  try {
    const update = { name: req.body.name, email: req.body.email, role: req.body.role, active: req.body.active };
    if (req.body.password) {
      if (req.body.password.length < 8) return res.status(400).json({ success: false, message: "Lozinka mora imati najmanje 8 znakova." });
      update.passwordHash = await bcrypt.hash(req.body.password, 12);
    }
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: "Korisnik nije pronađen." });
    res.json({ success: true, user });
  } catch (error) { next(error); }
});

module.exports = router;
