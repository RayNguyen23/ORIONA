const db = require("../config/db");
const engineService = require("../services/engineService");
const assetModel = require("../models/assetModel");
const { getIO } = require("../config/socket");
const adminActionService = require("../services/adminActionService");
const fs = require("fs").promises;
const path = require("path");

/**
 * ORIONA ADMIN CONTROLLER
 * Quản lý tài sản, điều tiết Bot và báo cáo tài chính
 */

// 1. Niêm yết tài sản mới (Xử lý .obj và thông tin tài chính)
exports.addNewAsset = async (req, res) => {
  // Đảm bảo lấy đúng tên biến từ req.body (thường gửi từ form-data là snake_case)
  const { name, description, total_value, apy, total_fragments } = req.body;

  const objPath = req.file ? `/uploads/${req.file.filename}` : null;

  try {
    // Ép kiểu để tránh lỗi SQL "undefined" hoặc sai định dạng số
    const v_totalValue = parseFloat(total_value || 0);
    const v_apy = parseFloat(apy || 0);
    const v_totalFragments = parseInt(total_fragments || 1000); // Mặc định 1000 nếu thiếu
    const v_description = description || "No description";

    // Kiểm tra dữ liệu bắt buộc
    if (!name || v_totalValue <= 0) {
      return res
        .status(400)
        .json({ error: "Missing required fields: name or total_value" });
    }

    const fragmentPrice = v_totalValue / v_totalFragments;

    // Sử dụng db.execute với các biến đã được kiểm tra (tránh undefined)
    // Try to insert with all columns, fallback to basic columns if new ones don't exist
    let result;
    try {
      [result] = await db.execute(
        `INSERT INTO assets (name, description, total_value, total_fragments, fragment_price, apy, obj_path, obj_url, base_yield_percent, current_yield_percent, category) 
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          name,
          v_description,
          v_totalValue,
          v_totalFragments,
          fragmentPrice,
          v_apy,
          objPath,
          objPath, // Also set obj_url for compatibility
          v_apy,  // base_yield_percent
          v_apy,  // current_yield_percent
          'digital', // category
        ],
      );
    } catch (err) {
      // Fallback if new columns don't exist yet
      if (err.code === 'ER_BAD_FIELD_ERROR') {
        [result] = await db.execute(
          `INSERT INTO assets (name, description, total_value, fragment_price, apy, obj_url) 
                 VALUES (?, ?, ?, ?, ?, ?)`,
          [
            name,
            v_description,
            v_totalValue,
            fragmentPrice,
            v_apy,
            objPath,
          ],
        );
      } else {
        throw err;
      }
    }

    const newAssetId = result.insertId;

    // Cập nhật vào Engine ngay lập tức để Bot có thể bắt đầu làm việc
    if (engineService && typeof engineService.syncAssetFromDB === "function") {
      await engineService.syncAssetFromDB(newAssetId, fragmentPrice, v_apy);
    }

    // Phát tín hiệu Real-time cho toàn sàn
    const io = getIO();
    if (io) {
      io.emit("NEW_ASSET_LISTED", { id: newAssetId, name, fragmentPrice });
    }

    res.status(201).json({
      success: true,
      message: "Asset listed successfully",
      asset: {
        id: newAssetId,
        name,
        fragmentPrice,
      },
    });
  } catch (err) {
    console.error("Critical Error in addNewAsset:", err.message);
    res
      .status(500)
      .json({ error: "Failed to list asset", details: err.message });
  }
};

// 1b. Delete all assets (admin only; CASCADE handles portfolios, price_history, etc.)
exports.deleteAllAssets = async (req, res) => {
  try {
    const [result] = await db.execute("DELETE FROM assets");
    const deletedCount = result.affectedRows ?? 0;
    if (engineService && typeof engineService.clearAssets === "function") {
      engineService.clearAssets();
    }
    const io = getIO();
    if (io) io.emit("ASSETS_DELETED", { count: deletedCount });
    res.json({
      success: true,
      message: `Deleted ${deletedCount} asset(s)`,
      deletedCount,
    });
  } catch (err) {
    console.error("deleteAllAssets error:", err.message);
    res.status(500).json({ error: "Failed to delete assets", details: err.message });
  }
};

// 2. Ghost Protocol: Thiết lập mục tiêu giá cho Bot
exports.setBotTarget = async (req, res) => {
  try {
    const result = await adminActionService.setBotTarget(req.body);
    res.json(result);
  } catch (err) {
    const status = err.message === "Asset not found" ? 404 : 400;
    res.status(status).json({ error: err.message || "Failed to set bot target" });
  }
};

// 2b. Price matrix: drive market price through a sequence of segments; each item has target_price and duration_minutes
exports.setPriceMatrix = async (req, res) => {
  const { assetId, matrix } = req.body;

  try {
    const v_assetId = parseInt(assetId, 10);
    if (isNaN(v_assetId) || !Array.isArray(matrix) || matrix.length === 0) {
      return res.status(400).json({ error: "Invalid parameters: assetId (number) and matrix (non-empty array) required" });
    }

    const idNum = Number(v_assetId);
    const inEngine = engineService.assets && engineService.assets[idNum];
    if (!inEngine && engineService.syncAssetFromDB) {
      const assetRow = await assetModel.findById(v_assetId);
      if (assetRow) {
        await engineService.syncAssetFromDB(
          v_assetId,
          assetRow.fragment_price,
          assetRow.apy,
        );
      } else {
        return res.status(404).json({ error: "Asset not found" });
      }
    }

    if (engineService && typeof engineService.setPriceMatrix === "function") {
      engineService.setPriceMatrix(v_assetId, matrix);
    }

    const totalMin = matrix.reduce((sum, row) => sum + (Number(row.duration_minutes ?? row.durationMinutes) || 0), 0);
    res.json({
      success: true,
      message: `Price matrix set for Asset #${v_assetId}: ${matrix.length} segments (${totalMin} min total)`,
    });
  } catch (err) {
    console.error("Price Matrix Error:", err.message);
    res.status(500).json({ error: "Failed to set price matrix" });
  }
};

// 3. Báo cáo tài chính (Money In / Money Out / Active Users) + quick stats for admin dashboard
exports.getFinancialOverview = async (req, res) => {
  try {
    const [deposits] = await db.execute(
      "SELECT SUM(amount) as total FROM transactions WHERE type = 'DEPOSIT'",
    );
    const [revenue] = await db.execute(
      "SELECT SUM(fee) as total FROM transactions WHERE type = 'BUY'",
    );
    const [users] = await db.execute(
      "SELECT COUNT(*) as total, SUM(balance) as vault FROM users",
    );
    const [inventory] = await db.execute(
      "SELECT SUM(fragment_count) as total_sold FROM portfolios",
    );
    const [newUsersToday] = await db.execute(
      "SELECT COUNT(*) as total FROM users WHERE created_at >= CURDATE()",
    );
    const [transactions24h] = await db.execute(
      "SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as volume, COALESCE(SUM(fee), 0) as fees FROM transactions WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)",
    );

    res.json({
      moneyIn: deposits[0]?.total || 0,
      platformRevenue: revenue[0]?.total || 0,
      userVault: users[0]?.vault || 0,
      totalUsers: users[0]?.total || 0,
      fragmentsCirculating: inventory[0]?.total_sold || 0,
      newUsersToday: newUsersToday[0]?.total || 0,
      transactionsLast24h: transactions24h[0]?.count || 0,
      volumeLast24h: transactions24h[0]?.volume || 0,
      feesLast24h: transactions24h[0]?.fees || 0,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("Finance Report Error:", err.message);
    res.status(500).json({ error: "Failed to fetch financial report" });
  }
};

// 4. Danh sách người dùng (phân trang, filter role/status)
exports.listUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const search = (req.query.search || "").trim();
    const role = (req.query.role || "").trim().toUpperCase();
    const status = (req.query.status || "").trim().toUpperCase();

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push("email LIKE ?");
      params.push(`%${search}%`);
    }
    if (role && (role === "USER" || role === "ADMIN")) {
      conditions.push("role = ?");
      params.push(role);
    }
    if (status && (status === "ACTIVE" || status === "BANNED")) {
      conditions.push("status = ?");
      params.push(status);
    }
    const whereClause = conditions.length ? " WHERE " + conditions.join(" AND ") : "";

    const [users] = await db.execute(
      `SELECT id, email, balance, earnings, role, status, created_at 
       FROM users ${whereClause} 
       ORDER BY id DESC 
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) as total FROM users ${whereClause}`,
      params,
    );

    res.json({
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        balance: parseFloat(u.balance || 0),
        earnings: parseFloat(u.earnings || 0),
        role: u.role,
        status: u.status,
        created_at: u.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (err) {
    console.error("List users error:", err.message);
    res.status(500).json({ error: "Failed to fetch users" });
  }
};

// 5. Danh sách giao dịch (phân trang, type, userId, from_date, to_date)
exports.listTransactions = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const type = req.query.type || "";
    const userId = req.query.userId || "";
    const fromDate = (req.query.from_date || "").trim();
    const toDate = (req.query.to_date || "").trim();

    let whereClause = " WHERE 1=1";
    const params = [];
    if (type) {
      whereClause += " AND t.type = ?";
      params.push(type);
    }
    if (userId) {
      whereClause += " AND t.user_id = ?";
      params.push(userId);
    }
    if (fromDate) {
      whereClause += " AND DATE(t.created_at) >= ?";
      params.push(fromDate);
    }
    if (toDate) {
      whereClause += " AND DATE(t.created_at) <= ?";
      params.push(toDate);
    }

    const [rows] = await db.execute(
      `SELECT t.id, t.user_id, t.asset_id, t.type, t.amount, t.fee, t.status, t.created_at, u.email 
       FROM transactions t 
       LEFT JOIN users u ON u.id = t.user_id 
       ${whereClause} 
       ORDER BY t.id DESC 
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [[{ total }]] = await db.execute(
      `SELECT COUNT(*) as total FROM transactions t ${whereClause}`,
      params,
    );

    res.json({
      transactions: rows.map((r) => ({
        id: r.id,
        user_id: r.user_id,
        user_email: r.email,
        asset_id: r.asset_id,
        type: r.type,
        amount: parseFloat(r.amount || 0),
        fee: parseFloat(r.fee || 0),
        status: r.status,
        created_at: r.created_at,
      })),
      pagination: { page, limit, total },
    });
  } catch (err) {
    console.error("List transactions error:", err.message);
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
};

// 6. Quản lý người dùng
exports.manageUserStatus = async (req, res) => {
  try {
    const result = await adminActionService.manageUserStatus(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || "User management action failed" });
  }
};

// 6b. Add budget to a user (credit balance)
exports.addBudget = async (req, res) => {
  try {
    const result = await adminActionService.addBudget(req.body || {});
    return res.json(result);
  } catch (err) {
    const status = err.message === "User not found" ? 404 : 400;
    return res.status(status).json({ error: err.message || "Failed to add budget" });
  }
};

// Normalize DB date to YYYY-MM-DD (MySQL2 may return Date objects)
function toDateString(val) {
  if (!val) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

// 7. User growth (for charts) — daily new users + cumulative, last N days
exports.getStatsUserGrowth = async (req, res) => {
  try {
    const days = Math.min(365, Math.max(7, parseInt(req.query.days) || 30));
    const [rows] = await db.execute(
      `SELECT DATE(created_at) as date, COUNT(*) as newUsers
       FROM users
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [days],
    );
    let total = 0;
    const series = (rows || []).map((r) => {
      total += Number(r.newUsers || 0);
      return {
        date: toDateString(r.date),
        newUsers: Number(r.newUsers || 0),
        totalUsers: total,
      };
    });
    res.json({ series });
  } catch (err) {
    console.error("User growth stats error:", err.message);
    res.status(500).json({ error: "Failed to fetch user growth stats" });
  }
};

// 8. Financial growth (for charts) — daily revenue & deposits, last N days
exports.getStatsFinancialGrowth = async (req, res) => {
  try {
    const days = Math.min(365, Math.max(7, parseInt(req.query.days) || 30));
    const [revenueRows] = await db.execute(
      `SELECT DATE(created_at) as date, SUM(fee) as revenue
       FROM transactions
       WHERE type = 'BUY' AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [days],
    );
    const [depositRows] = await db.execute(
      `SELECT DATE(created_at) as date, SUM(amount) as deposits
       FROM transactions
       WHERE type = 'DEPOSIT' AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [days],
    );
    const byDate = {};
    (revenueRows || []).forEach((r) => {
      const d = toDateString(r.date);
      if (!byDate[d]) byDate[d] = { date: d, revenue: 0, deposits: 0 };
      byDate[d].revenue = parseFloat(r.revenue || 0);
    });
    (depositRows || []).forEach((r) => {
      const d = toDateString(r.date);
      if (!byDate[d]) byDate[d] = { date: d, revenue: 0, deposits: 0 };
      byDate[d].deposits = parseFloat(r.deposits || 0);
    });
    const series = Object.keys(byDate)
      .sort()
      .map((date) => ({ date, ...byDate[date] }));
    res.json({ series });
  } catch (err) {
    console.error("Financial growth stats error:", err.message);
    res.status(500).json({ error: "Failed to fetch financial growth stats" });
  }
};

// 9. Delete all projects — clear entire database and public/uploads (admin only)
exports.deleteAllProjects = async (req, res) => {
  try {
    const tables = [
      "earnings_history",
      "whale_activity",
      "market_stats",
      "portfolios",
      "transactions",
      "price_history",
      "bot_trajectories",
      "ghost_events",
      "assets",
      "daily_missions",
      "users",
    ];
    await db.execute("SET FOREIGN_KEY_CHECKS = 0");
    for (const table of tables) {
      try {
        await db.execute(`TRUNCATE TABLE \`${table}\``);
      } catch (e) {
        // Table may not exist in older migrations; skip
      }
    }
    await db.execute("SET FOREIGN_KEY_CHECKS = 1");

    if (engineService && typeof engineService.clearAssets === "function") {
      engineService.clearAssets();
    }
    const io = getIO();
    if (io) io.emit("ASSETS_DELETED", { count: "all" });

    const uploadsDir = path.join(__dirname, "..", "..", "public", "uploads");
    try {
      const entries = await fs.readdir(uploadsDir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(uploadsDir, entry.name);
        if (entry.isFile()) await fs.unlink(full);
        else await fs.rm(full, { recursive: true });
      }
    } catch (dirErr) {
      if (dirErr.code !== "ENOENT") console.error("deleteAllProjects uploads:", dirErr.message);
    }

    res.json({
      success: true,
      message: "All projects, database, and uploads cleared.",
    });
  } catch (err) {
    console.error("deleteAllProjects error:", err.message);
    res.status(500).json({ error: "Failed to delete all projects", details: err.message });
  }
};

// 10. Database status — row counts per table (for bar chart)
const DB_TABLES = [
  "users",
  "assets",
  "portfolios",
  "transactions",
  "price_history",
  "bot_trajectories",
  "ghost_events",
  "market_stats",
  "whale_activity",
  "earnings_history",
];

exports.getStatsDatabaseStatus = async (req, res) => {
  try {
    const series = [];
    for (const table of DB_TABLES) {
      try {
        const [rows] = await db.execute(`SELECT COUNT(*) as count FROM \`${table}\``);
        series.push({ name: table, count: Number(rows[0]?.count || 0) });
      } catch {
        series.push({ name: table, count: 0 });
      }
    }
    res.json({ series });
  } catch (err) {
    console.error("Database status error:", err.message);
    res.status(500).json({ error: "Failed to fetch database status" });
  }
};

// 11. List database tables with row counts (for Database section)
exports.getDatabaseTables = async (req, res) => {
  try {
    const tables = [];
    for (const name of DB_TABLES) {
      try {
        const [rows] = await db.execute(`SELECT COUNT(*) as count FROM \`${name}\``);
        tables.push({ name, count: Number(rows[0]?.count || 0) });
      } catch {
        tables.push({ name, count: 0 });
      }
    }
    res.json({ tables });
  } catch (err) {
    console.error("getDatabaseTables error:", err.message);
    res.status(500).json({ error: "Failed to list tables", details: err.message });
  }
};

// 12. Get table data (paginated)
exports.getTableData = async (req, res) => {
  const { tableName } = req.params;
  const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 50));
  const offset = Math.max(0, parseInt(req.query.offset) || 0);
  if (!DB_TABLES.includes(tableName)) {
    return res.status(400).json({ error: "Invalid table name" });
  }
  try {
    const [rows] = await db.execute(
      `SELECT * FROM \`${tableName}\` ORDER BY id DESC LIMIT ? OFFSET ?`,
      [limit, offset],
    );
    const [[{ total }]] = await db.execute(`SELECT COUNT(*) as total FROM \`${tableName}\``);
    res.json({ rows, total: Number(total || 0) });
  } catch (err) {
    if (err.code === "ER_BAD_FIELD_ERROR") {
      try {
        const [rows] = await db.execute(`SELECT * FROM \`${tableName}\` LIMIT ? OFFSET ?`, [limit, offset]);
        const [[r]] = await db.execute(`SELECT COUNT(*) as total FROM \`${tableName}\``);
        return res.json({ rows, total: Number(r?.total || 0) });
      } catch (e) {
        return res.status(500).json({ error: e.message });
      }
    }
    res.status(500).json({ error: err.message });
  }
};

// 13. Update row by primary key (id)
exports.updateTableRow = async (req, res) => {
  const { tableName } = req.params;
  const { id, ...updates } = req.body;
  if (!DB_TABLES.includes(tableName) || id == null) {
    return res.status(400).json({ error: "Invalid table or id" });
  }
  const keys = Object.keys(updates).filter((k) => updates[k] !== undefined);
  if (keys.length === 0) return res.status(400).json({ error: "No fields to update" });
  const setClause = keys.map((k) => `\`${k}\` = ?`).join(", ");
  try {
    const [result] = await db.execute(
      `UPDATE \`${tableName}\` SET ${setClause} WHERE id = ?`,
      [...keys.map((k) => updates[k]), id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: "Row not found" });
    res.json({ success: true, message: "Updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 14. Delete row by id
exports.deleteTableRow = async (req, res) => {
  const { tableName, id } = req.params;
  if (!DB_TABLES.includes(tableName)) return res.status(400).json({ error: "Invalid table name" });
  try {
    const [result] = await db.execute(`DELETE FROM \`${tableName}\` WHERE id = ?`, [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: "Row not found" });
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 15. Copy row (insert copy, omit id)
exports.copyTableRow = async (req, res) => {
  const { tableName } = req.params;
  const { id } = req.body;
  if (!DB_TABLES.includes(tableName) || id == null) return res.status(400).json({ error: "Invalid table or id" });
  try {
    const [rows] = await db.execute(`SELECT * FROM \`${tableName}\` WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ error: "Row not found" });
    const row = rows[0];
    const copy = { ...row };
    delete copy.id;
    const cols = Object.keys(copy).filter((k) => copy[k] !== undefined);
    const placeholders = cols.map(() => "?").join(", ");
    const [result] = await db.execute(
      `INSERT INTO \`${tableName}\` (\`${cols.join("`, `")}\`) VALUES (${placeholders})`,
      cols.map((c) => copy[c]),
    );
    res.json({ success: true, newId: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 16. Database query (key-gated): validate key or run read-only query
const READ_ONLY_PREFIXES = ["SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN"];
function isReadOnlyQuery(sql) {
  const trimmed = (sql || "").trim();
  if (!trimmed) return false;
  const firstWord = trimmed.split(/\s+/)[0].toUpperCase();
  return READ_ONLY_PREFIXES.some((p) => firstWord === p);
}

exports.runDatabaseQuery = async (req, res) => {
  const { key, query } = req.body || {};
  const expectedKey = process.env.ADMIN_QUERY_KEY;
  if (!expectedKey || (key || "").trim() !== expectedKey.trim()) {
    return res.status(401).json({ error: "Invalid key" });
  }
  const sql = (query || "").trim();
  if (!sql) {
    return res.json({ valid: true });
  }
  const firstStatement = sql.split(";")[0].trim();
  if (!firstStatement) return res.json({ valid: true });
  if (!isReadOnlyQuery(firstStatement)) {
    return res.status(400).json({
      error: "Only read-only queries allowed (SELECT, SHOW, DESCRIBE, EXPLAIN)",
    });
  }
  try {
    const [rows] = await db.execute(firstStatement);
    const columns = rows.length && typeof rows[0] === "object" ? Object.keys(rows[0]) : [];
    const data = rows.map((r) => (r && typeof r === "object" ? { ...r } : r));
    return res.json({ columns, rows: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Query failed" });
  }
};

// 17. Bots status — active and recently completed (mission complete); include completed_at and target time for display
exports.getBotsStatus = async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT bt.id, bt.asset_id, bt.target_price, bt.duration_minutes, bt.is_active, bt.created_at, bt.completed_at,
              a.name as asset_name, a.fragment_price as current_price
       FROM bot_trajectories bt
       JOIN assets a ON a.id = bt.asset_id
       WHERE bt.is_active = 1
          OR (bt.completed_at IS NOT NULL AND bt.completed_at >= DATE_SUB(NOW(), INTERVAL 7 DAY))
       ORDER BY COALESCE(bt.completed_at, bt.created_at) DESC, bt.id DESC`,
    );
    const list = rows.map((r) => {
      const assetId = r.asset_id;
      const idNum = Number(assetId);
      const engineAsset = engineService.assets && engineService.assets[idNum];
      const current = engineAsset != null && typeof engineAsset.price === "number"
        ? engineAsset.price
        : parseFloat(r.current_price || 0);
      const target = parseFloat(r.target_price || 0);
      let percentToTarget = 0;
      if (target > 0) {
        percentToTarget = Math.min(100, Math.round((current / target) * 100));
      }
      const hasActiveTarget = engineService.hasActiveTarget && engineService.hasActiveTarget(idNum);
      const completedAt = r.completed_at ? (r.completed_at instanceof Date ? r.completed_at.toISOString() : r.completed_at) : null;
      const createdAt = r.created_at ? (r.created_at instanceof Date ? r.created_at.getTime() : new Date(r.created_at).getTime()) : null;
      const durationMs = (r.duration_minutes || 0) * 60 * 1000;
      const targetEndTime = createdAt && durationMs ? new Date(createdAt + durationMs).toISOString() : null;
      return {
        id: r.id,
        assetId,
        assetName: r.asset_name,
        targetPrice: target,
        currentPrice: current,
        durationMinutes: r.duration_minutes,
        isActive: Boolean(r.is_active),
        isActiveInEngine: !!hasActiveTarget,
        percentToTarget,
        completedAt,
        targetEndTime,
      };
    });
    res.json({ bots: list });
  } catch (err) {
    console.error("getBotsStatus error:", err.message);
    res.status(500).json({ error: "Failed to fetch bots status", details: err.message });
  }
};

// 18. Stop bot — clear target in engine and mark trajectory inactive in DB
exports.stopBot = async (req, res) => {
  try {
    const result = await adminActionService.stopBot(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || "Failed to stop bot" });
  }
};

// 19. Bot activity log — recent engine/bot events for admin overview
exports.getBotsActivityLog = async (req, res) => {
  try {
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 100);
    const entries = engineService.getActivityLog && typeof engineService.getActivityLog === "function"
      ? engineService.getActivityLog(limit)
      : [];
    res.json({ entries });
  } catch (err) {
    console.error("getBotsActivityLog error:", err.message);
    res.status(500).json({ error: "Failed to fetch bot activity log", details: err.message });
  }
};

// AI query (Gemini) — automate admin tasks with natural language
const geminiService = require("../services/geminiService");

exports.aiQuery = async (req, res) => {
  const prompt = (req.body?.prompt || "").trim();
  if (!prompt) {
    return res.status(400).json({ error: "prompt is required" });
  }
  try {
    const result = await geminiService.query(prompt);
    res.json({
      reply: result.reply,
      context: result.context ? { totalUsers: result.context.totalUsers, platformRevenue: result.context.platformRevenue, assetsCount: (result.context.assets || []).length } : undefined,
      executed_actions: result.executed_actions || [],
    });
  } catch (err) {
    console.error("aiQuery error:", err.message);
    const msg = err.message || "AI query failed";
    const isQuota =
      err.code === "GEMINI_QUOTA" ||
      err.status === 429 ||
      (msg && (msg.includes("quota") || msg.includes("rate limit")));
    if (isQuota) {
      return res.status(429).json({
        error: msg,
        retryAfter: err.retryAfter,
      });
    }
    res.status(500).json({
      error: msg,
      hint: msg.includes("GEMINI_API_KEY") ? "Set GEMINI_API_KEY (or GOOGLE_API_KEY) in .env" : undefined,
    });
  }
};
