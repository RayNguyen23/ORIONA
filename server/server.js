const http = require("http");
const app = require("./src/app");
const { initSocket } = require("./src/config/socket");
const engineService = require("./src/services/engineService");
const migrationService = require("./src/services/migrationService");
const logger = require("./src/utils/logger");
require("dotenv").config();

/**
 * ORIONA MAIN SERVER
 * Trạm khởi hành của toàn bộ hệ sinh thái tài chính 3D
 */

const PORT = process.env.PORT || 3001;

// 1. Tạo Server HTTP từ ứng dụng Express
const server = http.createServer(app);

// 2. Khởi động EngineService (Ghost Protocol & Streaming Dividends)
async function bootstrap() {
  try {
    logger.info("🛰️ Starting ORIONA Core Engine...");

    // Security: in production, JWT_SECRET must be set and must not be the default
    if (process.env.NODE_ENV === "production") {
      const secret = process.env.JWT_SECRET;
      if (!secret || secret.trim() === "" || secret === "ORIONA_SECRET") {
        logger.error("❌ JWT_SECRET must be set to a strong value in production. Refusing to start.");
        process.exit(1);
      }
    }

    // Step 1: Initialize database (check connection, verify tables, run migrations)
    logger.info("📦 Initializing database...");
    const dbInitialized = await migrationService.initialize();
    if (!dbInitialized) {
      logger.error("❌ Database initialization failed. Server cannot start.");
      process.exit(1);
    }

    // Step 2: Socket.io (optional Redis adapter when REDIS_URL set for multi-node)
    const io = await initSocket(server);

    // Step 3: Engine (tick loop + dividends) — run on ONE instance only when scaling (set RUN_ENGINE=0 on other instances)
    if (process.env.RUN_ENGINE !== "0") {
      await engineService.start();
    } else {
      logger.info("Engine disabled (RUN_ENGINE=0). This instance is for API/socket only.");
    }

    // Step 4: Lắng nghe yêu cầu từ người dùng (0.0.0.0 = accept LAN)
    server.listen(PORT, "0.0.0.0", () => {
      logger.info(`Server started on port ${PORT}`);
      logger.info("Endpoints: GET /health, POST /api/admin/ai/query, /api/auth, /api/admin/*, ...");
    });
  } catch (err) {
    logger.error("Failed to bootstrap ORIONA Engine: " + err.message);
    logger.error(err.stack);
    process.exit(1); // Dừng hệ thống nếu Engine không thể khởi động
  }
}

// Xử lý khi Server bị tắt đột ngột
process.on("SIGTERM", () => {
  logger.info("SIGTERM signal received. Closing ORIONA Server...");
  server.close(() => {
    logger.info("Server closed. Goodbye!");
    process.exit(0);
  });
});

bootstrap();
