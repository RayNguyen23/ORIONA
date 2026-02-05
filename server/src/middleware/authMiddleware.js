const jwt = require("jsonwebtoken");

/**
 * ORIONA AUTH MIDDLEWARE (highest security)
 * JWT secret required in production; no default fallback.
 */

const DEFAULT_SECRET = "ORIONA_SECRET";
const isProduction = process.env.NODE_ENV === "production";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (isProduction && (!secret || secret.trim() === "" || secret === DEFAULT_SECRET)) {
    return null; // Force failure in production if weak/missing secret
  }
  return secret || DEFAULT_SECRET;
}

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(403).json({
      error: "Truy cập bị từ chối. Vui lòng đăng nhập!",
    });
  }

  const secret = getJwtSecret();
  if (!secret) {
    console.error("[AUTH] JWT_SECRET missing or default in production.");
    return res.status(503).json({ error: "Server configuration error." });
  }

  try {
    const decoded = jwt.verify(token, secret);
    req.userId = decoded.id;
    req.userRole = decoded.role;
    next();
  } catch (err) {
    console.error("[AUTH] Token Validation Failed:", err.message);
    return res.status(401).json({
      error: "Phiên làm việc hết hạn. Vui lòng đăng nhập lại.",
    });
  }
};

/**
 * ADMIN MIDDLEWARE
 * 1. Role must be ADMIN.
 * 2. If ADMIN_API_KEY is set, request must include X-Admin-Key header matching it (extra lock).
 */
const adminMiddleware = (req, res, next) => {
  if (req.userRole !== "ADMIN") {
    return res.status(403).json({
      error: "Quyền truy cập bị từ chối. Khu vực dành riêng cho Admin!",
    });
  }
  const adminKey = process.env.ADMIN_API_KEY;
  if (adminKey && adminKey.trim() !== "") {
    const provided = (req.headers["x-admin-key"] || "").trim();
    if (provided !== adminKey.trim()) {
      return res.status(403).json({
        error: "Admin key required.",
      });
    }
  }
  next();
};

module.exports = { authMiddleware, adminMiddleware };
