const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { calculateProfitability } = require("../services/calculationService");

const router = express.Router();
router.use(requireAuth);

router.post("/", (req, res) => {
  const result = calculateProfitability(
    req.body.expectedHours,
    req.body.distance,
    req.body.fuelCost,
    req.body.materialCost,
    req.body.assistantCost,
    req.body.otherCosts,
    req.body.plannedPrice,
    req.body.actualCosts
  );
  res.json({ success: true, ...result });
});

module.exports = router;
