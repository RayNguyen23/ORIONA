const express = require("express");
const cors = require("cors");
const path = require("path");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const logger = require("./utils/logger");
const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

// Import Routes
const authRoutes = require("./routes/authRoutes");
const assetRoutes = require("./routes/assetRoutes");
const adminRoutes = require("./routes/adminRoutes");
const profileRoutes = require("./routes/profileRoutes");
const portfolioRoutes = require("./routes/portfolioRoutes");
const tradeRoutes = require("./routes/tradeRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const marketRoutes = require("./routes/marketRoutes");
const ghostEventRoutes = require("./routes/ghostEventRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const watchlistRoutes = require("./routes/watchlistRoutes");
const priceAlertsRoutes = require("./routes/priceAlertsRoutes");

const app = express();

/**
 * ORIONA APPLICATION CONFIGURATION
 */

// 1. Security headers (highest security)
app.use(
  helmet({
    contentSecurityPolicy: process.env.NODE_ENV === "production",
    crossOriginEmbedderPolicy: false, // allow iframes/embeds if needed
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  }),
);

// CORS: allow all origins (Expo web, mobile); restrict in production via CORS_ORIGIN
const corsOrigin = process.env.CORS_ORIGIN;
app.use(
  cors({
    origin: corsOrigin ? corsOrigin.split(",").map((o) => o.trim()) : true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Key"],
    credentials: true,
  }),
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Rate limiting (general)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 500,
  message: { error: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Stricter rate limit for auth (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10) || 10,
  message: { error: "Too many login attempts. Try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

// 2. Logger Middleware: Ghi lại mọi Request để theo dõi hành vi
const publicDir = path.join(__dirname, "../public");
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.url} - IP: ${req.ip}`);
  next();
});

// 3. Swagger API Documentation
const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "ORIONA API Documentation",
      version: "1.0.0",
      description:
        "Hệ thống quản lý tài sản 3D phân mảnh và giao dịch Real-time",
    },
    servers: [{ url: "http://localhost:3001" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  apis: ["./src/routes/*.js"], // Đường dẫn tới các file route
};

const swaggerSpecs = swaggerJsdoc(swaggerOptions);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpecs));

// 5. Định nghĩa các API Endpoints
app.use("/api/auth", authRoutes); // Đăng ký, Đăng nhập, Reset
app.use("/api/assets", assetRoutes); // Xem thị trường, biểu đồ, ví mảnh
app.use("/api/admin", adminRoutes); // Quản trị Bot, Niêm yết 3D
app.use("/api/profile", profileRoutes); // Profile management
app.use("/api/portfolio", portfolioRoutes); // Portfolio and fragments
app.use("/api/trade", tradeRoutes); // Buy/sell fragments
app.use("/api/transactions", transactionRoutes); // Transaction history
app.use("/api/market", marketRoutes); // Market stats, trending, whale activity
app.use("/api/ghost-events", ghostEventRoutes); // Ghost protocol events
app.use("/api/payment", paymentRoutes); // Client payment verification (Sepay)
app.use("/api/watchlist", watchlistRoutes); // User favorites / watchlist
app.use("/api/price-alerts", priceAlertsRoutes); // Price alerts

// 3D viewer page for admin iframe and mobile WebView: /viewer/:id?format=glb|obj
app.get("/viewer/:id", (req, res) => {
  res.sendFile(path.join(publicDir, "viewer.html"));
});

// Client payment page: /client/payment/:uuid — serves public/payment/index.html (uuid from user, not numeric id)
app.get("/client/payment/:uuid", (req, res) => {
  res.sendFile(path.join(publicDir, "payment", "index.html"));
});

// Client withdraw page: /client/withdraw/:uuid
app.get("/client/withdraw/:uuid", (req, res) => {
  res.sendFile(path.join(publicDir, "withdraw", "index.html"));
});

// Health check for load balancer / orchestrator (scale: 1M users)
app.get("/health", async (req, res) => {
  let dbOk = false;
  try {
    const db = require("./config/db");
    const conn = await db.getConnection();
    await conn.ping();
    conn.release();
    dbOk = true;
  } catch (_) {}
  res.status(dbOk ? 200 : 503).json({ status: dbOk ? "ok" : "degraded", db: dbOk ? "ok" : "error" });
});

// 6. Static files (after API so /health and /api/* are never shadowed)
app.use(express.static(publicDir));

// 7. Xử lý lỗi 404
app.use((req, res) => {
  res
    .status(404)
    .json({ error: "Endpoint không tồn tại trên hệ thống ORIONA" });
});

// 8. Global Error Handler (Xử lý lỗi tập trung)
app.use((err, req, res, next) => {
  logger.error(`[GLOBAL ERROR] ${err.stack}`);
  res.status(500).json({
    error: "Lỗi hệ thống nội bộ",
    message: process.env.NODE_ENV === "development" ? err.message : null,
  });
});

module.exports = app;
