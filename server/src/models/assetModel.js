const db = require("../config/db");

/**
 * ORIONA ASSET MODEL
 * Quản lý tương tác dữ liệu liên quan đến Tài sản và Phân mảnh (Fragments)
 */

class AssetModel {
  // 1. Tìm tài sản theo ID
  async findById(id) {
    const [rows] = await db.execute("SELECT * FROM assets WHERE id = ?", [id]);
    return rows[0];
  }

  // 2. Lấy danh sách tài sản đang hoạt động
  async getAllListed() {
    const [rows] = await db.execute(
      "SELECT * FROM assets WHERE status = 'LISTED' ORDER BY created_at DESC",
    );
    return rows;
  }

  // 3. Cập nhật giá mảnh tài sản (Dùng cho EngineService) — persist whatever price the engine sets (no cap)
  async updatePrice(id, newPrice) {
    const price = parseFloat(newPrice);
    if (!Number.isFinite(price) || price < 0) return;
    return await db.execute(
      "UPDATE assets SET fragment_price = ? WHERE id = ?",
      [price, id],
    );
  }

  // 4. Lưu lịch sử giá (Phục vụ vẽ biểu đồ) — persist every 30s from engine to avoid overflow
  async logPriceHistory(assetId, price) {
    return await db.execute(
      "INSERT INTO price_history (asset_id, price) VALUES (?, ?)",
      [assetId, price],
    );
  }

  // 4b. Prune price_history per asset: keep only last keepLast rows to avoid DB overflow
  async prunePriceHistory(assetId, keepLast = 2000) {
    const [[row]] = await db.execute(
      "SELECT id FROM price_history WHERE asset_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?",
      [assetId, keepLast],
    );
    if (!row || row.id == null) return;
    await db.execute("DELETE FROM price_history WHERE asset_id = ? AND id < ?", [assetId, row.id]);
  }

  // 5. Kiểm tra quyền sở hữu mảnh của người dùng
  async getUserFragments(userId, assetId) {
    const [rows] = await db.execute(
      "SELECT fragment_count FROM portfolios WHERE user_id = ? AND asset_id = ?",
      [userId, assetId],
    );
    return rows.length > 0 ? rows[0].fragment_count : 0;
  }

  // 5b. Lấy toàn bộ portfolio của user (asset_id, fragment_count, drip_enabled) cho engine dividends
  async getUserPortfolio(userId) {
    if (userId == null || userId === undefined) return [];
    try {
      const [rows] = await db.execute(
        "SELECT asset_id, fragment_count, COALESCE(drip_enabled, 0) AS drip_enabled FROM portfolios WHERE user_id = ? AND fragment_count > 0",
        [userId],
      );
      return rows.map((r) => ({
        asset_id: r.asset_id,
        fragment_count: r.fragment_count,
        drip_enabled: !!(r.drip_enabled && r.drip_enabled !== 0),
      }));
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        const [rows] = await db.execute(
          "SELECT asset_id, fragment_count FROM portfolios WHERE user_id = ? AND fragment_count > 0",
          [userId],
        );
        return rows.map((r) => ({ ...r, drip_enabled: false }));
      }
      throw e;
    }
  }

  // 5c. Bật/tắt DRIP (dividend reinvestment) cho (user, asset)
  async setDrip(userId, assetId, enabled) {
    const [r] = await db.execute(
      "UPDATE portfolios SET drip_enabled = ? WHERE user_id = ? AND asset_id = ?",
      [enabled ? 1 : 0, userId, assetId],
    );
    return r.affectedRows > 0;
  }

  // 5c. Batch: lấy portfolio cho nhiều user (cho engine dividends scale 1M users)
  async getPortfoliosForUserIds(userIds) {
    if (!Array.isArray(userIds) || userIds.length === 0) return [];
    const unique = [...new Set(userIds)].filter((id) => id != null && id !== undefined);
    if (unique.length === 0) return [];
    const placeholders = unique.map(() => "?").join(",");
    const [rows] = await db.execute(
      `SELECT user_id, asset_id, fragment_count FROM portfolios WHERE user_id IN (${placeholders}) AND fragment_count > 0`,
      unique,
    );
    return rows;
  }

  // 6. Cập nhật số lượng mảnh sau khi mua/bán
  // Sử dụng cơ chế ON DUPLICATE KEY UPDATE để tối ưu hóa hiệu suất
  async updatePortfolio(userId, assetId, countChange) {
    return await db.execute(
      `INSERT INTO portfolios (user_id, asset_id, fragment_count) 
             VALUES (?, ?, ?) 
             ON DUPLICATE KEY UPDATE fragment_count = fragment_count + ?`,
      [userId, assetId, countChange, countChange],
    );
  }

  // 7. Thống kê tổng số mảnh đã bán ra của một tài sản
  async getTotalSoldFragments(assetId) {
    const [rows] = await db.execute(
      "SELECT SUM(fragment_count) as total_sold FROM portfolios WHERE asset_id = ?",
      [assetId],
    );
    return rows[0].total_sold || 0;
  }
}

module.exports = new AssetModel();
