function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ success: false, message: "Potrebna je prijava." });
  }
  next();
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
