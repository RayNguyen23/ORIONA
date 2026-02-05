const winston = require("winston");
const path = require("path");

/**
 * ORIONA LOGGER SYSTEM
 * Phân tách nhật ký hệ thống để quản trị dòng tiền và lỗi kỹ thuật
 */

const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    }),
  ),
  transports: [
    // 1. Ghi tất cả lỗi vào file error.log
    new winston.transports.File({
      filename: path.join(__dirname, "../../logs/error.log"),
      level: "error",
    }),
    // 2. Ghi nhật ký giao dịch tài chính vào finance.log
    new winston.transports.File({
      filename: path.join(__dirname, "../../logs/finance.log"),
      level: "info",
    }),
    // 3. Hiển thị ra Console để Debug khi đang phát triển
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple(),
      ),
    }),
  ],
});

module.exports = logger;
