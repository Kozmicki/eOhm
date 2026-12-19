const express = require("express");
const Client = require("../models/Client");
const Service = require("../models/Service");
const Supplier = require("../models/Supplier");
const Material = require("../models/Material");
const Equipment = require("../models/Equipment");
const Expense = require("../models/Expense");
const Project = require("../models/Project");
const ActivityLog = require("../models/ActivityLog");
const { requireAuth } = require("../middleware/auth");

const definitions = {
  clients: { model: Client, name: "Klijent" },
  services: { model: Service, name: "Usluga" },
  suppliers: { model: Supplier, name: "Dobavljač" },
  materials: { model: Material, name: "Materijal" },
  equipment: { model: Equipment, name: "Oprema" },
  expenses: { model: Expense, name: "Trošak" },
  projects: { model: Project, name: "Projekt" },
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function registerResourceRoutes(app) {
  for (const [pathName, definition] of Object.entries(definitions)) {
    const router = express.Router();
    router.use(requireAuth);

    router.get("/", async (req, res, next) => {
      try {
        const query = {};
        if (req.query.archived !== undefined) query.archived = req.query.archived === "true";
        if (req.query.category) query.category = req.query.category;
        if (req.query.search) {
          const expression = new RegExp(escapeRegex(req.query.search), "i");
          query.$or = [
            { name: expression },
            { code: expression },
            { email: expression },
            { description: expression },
          ].filter((item) => Object.keys(item).length);
        }
        const limit = Math.min(Number(req.query.limit) || 100, 500);
        const page = Math.max(Number(req.query.page) || 1, 1);
        let itemQuery = definition.model.find(query);
        if (definition.model.schema.path("supplier")) itemQuery = itemQuery.populate("supplier", "name");
        if (definition.model.schema.path("client")) itemQuery = itemQuery.populate("client", "name");
        const [items, total] = await Promise.all([
          itemQuery.sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
          definition.model.countDocuments(query),
        ]);
        res.json({ success: true, items, total, page, limit });
      } catch (error) {
        next(error);
      }
    });

    router.post("/", async (req, res, next) => {
      try {
        if (!req.body || typeof req.body !== "object") return res.status(400).json({ success: false, message: "Neispravan JSON." });
        const item = await definition.model.create(req.body);
        await ActivityLog.create({
          user: req.session.user.id,
          action: "kreirano",
          entityType: definition.name,
          entityId: item.id,
          description: `${definition.name} je kreiran.`,
        });
        res.status(201).json({ success: true, item });
      } catch (error) {
        next(error);
      }
    });

    router.get("/:id", async (req, res, next) => {
      try {
        let itemQuery = definition.model.findById(req.params.id);
        if (definition.model.schema.path("supplier")) itemQuery = itemQuery.populate("supplier", "name");
        if (definition.model.schema.path("client")) itemQuery = itemQuery.populate("client", "name");
        const item = await itemQuery;
        if (!item) return res.status(404).json({ success: false, message: `${definition.name} nije pronađen.` });
        res.json({ success: true, item });
      } catch (error) {
        next(error);
      }
    });

    router.put("/:id", async (req, res, next) => {
      try {
        const item = await definition.model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!item) return res.status(404).json({ success: false, message: `${definition.name} nije pronađen.` });
        await ActivityLog.create({
          user: req.session.user.id,
          action: "uređeno",
          entityType: definition.name,
          entityId: item.id,
          description: `${definition.name} je uređeno.`,
        });
        res.json({ success: true, item });
      } catch (error) {
        next(error);
      }
    });

    router.patch("/:id/archive", async (req, res, next) => {
      try {
        const item = await definition.model.findByIdAndUpdate(req.params.id, { archived: true }, { new: true });
        if (!item) return res.status(404).json({ success: false, message: `${definition.name} nije pronađen.` });
        res.json({ success: true, item });
      } catch (error) {
        next(error);
      }
    });

    router.delete("/:id", async (req, res, next) => {
      try {
        const item = await definition.model.findById(req.params.id);
        if (!item) return res.status(404).json({ success: false, message: `${definition.name} nije pronađen.` });
        item.archived = true;
        await item.save();
        res.json({ success: true, message: `${definition.name} je arhiviran.` });
      } catch (error) {
        next(error);
      }
    });

    app.use(`/api/${pathName}`, router);
  }
}

module.exports = { registerResourceRoutes };
