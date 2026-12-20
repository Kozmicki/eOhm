const jwt = require("jsonwebtoken");
const User = require("../models/User");

function rejectSession(req, res, next, message) {
  if (!req.session) return res.status(401).json({ success: false, message });
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("elektro.sid");
    res.status(401).json({ success: false, message });
  });
}

async function requireAuth(req, res, next) {
  const token = req.session?.authToken;
  if (!req.session?.user || !token) {
    return rejectSession(req, res, next, "Potrebna je prijava.");
  }
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], issuer: "elektro-erp" });
    if (claims.sub !== req.session.user.id || claims.role !== req.session.user.role) {
      return rejectSession(req, res, next, "Sesija nije valjana.");
    }
  } catch {
    return rejectSession(req, res, next, "Sesija je istekla. Prijavite se ponovno.");
  }

  try {
    const user = await User.findById(claims.sub).select("role active");
    if (!user?.active || user.role !== claims.role) {
      return rejectSession(req, res, next, "Korisnički račun je promijenjen ili deaktiviran. Prijavite se ponovno.");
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
