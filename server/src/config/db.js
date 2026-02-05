const mysql = require("mysql2/promise");
require("dotenv").config();

/**
 * ORIONA DATABASE CONFIGURATION
 * Sử dụng Connection Pool để tối ưu hóa hiệu suất cho Ghost Protocol
 */

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "oriona",
  port: process.env.DB_PORT || 3306,

  // Cấu hình Pool để chịu tải cao (scale: 1M users → 100–200 per app instance)
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_POOL_SIZE, 10) || 20,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
};

// Khởi tạo Pool
const pool = mysql.createPool(dbConfig);

/**
 * Check if database exists, create if it doesn't
 */
async function ensureDatabase() {
  const dbName = dbConfig.database;
  const configWithoutDb = { ...dbConfig };
  delete configWithoutDb.database;

  const tempPool = mysql.createPool(configWithoutDb);
  
  try {
    // Check if database exists
    const [databases] = await tempPool.execute(
      `SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?`,
      [dbName]
    );

    if (databases.length === 0) {
      await tempPool.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    }
  } catch (err) {
    console.error(`[DATABASE] Error ensuring database: ${err.message}`);
    throw err;
  } finally {
    await tempPool.end();
  }
}

// Ensure database exists before initializing pool
(async () => {
  try {
    await ensureDatabase();
    const connection = await pool.getConnection();
    connection.release();
  } catch (err) {
    console.error("[DATABASE] Connection failed:", err.message);
    // Don't exit here - let migration service handle it with better error messages
  }
})();

module.exports = pool;
