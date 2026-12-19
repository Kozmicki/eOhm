const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function requireAuth(req, res, next) {
  const token = req.session?.authToken;
  if (!req.session?.user || !token) {
    return res.status(401).json({ success: false, message: "Potrebna je prijava." });
  }
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], issuer: "elektro-erp" });
    if (claims.sub !== req.session.user.id || claims.role !== req.session.user.role) {
      return res.status(401).json({ success: false, message: "Sesija nije valjana." });
    }
  } catch {
    return res.status(401).json({ success: false, message: "Sesija je istekla. Prijavite se ponovno." });
  }

  try {
    const user = await User.findById(claims.sub).select("role active");
    if (!user?.active || user.role !== claims.role) {
      return res.status(401).json({ success: false, message: "Korisnički račun je promijenjen ili deaktiviran. Prijavite se ponovno." });
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session?.user || !roles.includes(req.session.user.role)) {
      return res.status(403).json({ success: false, message: "Nemate ovlasti za ovu radnju." });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
