const db = require("../config/db");

/**
 * ORIONA USER MODEL
 * Quản lý số dư, tiền lãi và định danh người dùng
 */

class UserModel {
  // 1. Tìm người dùng theo ID
  async findById(id) {
    const [rows] = await db.execute(
      "SELECT id, email, balance, earnings, role, status FROM users WHERE id = ?",
      [id],
    );
    return rows[0];
  }

  // 1b. Lấy wallet address (Ethereum) cho blockchain sync
  async getWalletAddress(userId) {
    try {
      const [rows] = await db.execute(
        "SELECT wallet_address FROM users WHERE id = ?",
        [userId],
      );
      const addr = rows[0]?.wallet_address;
      if (typeof addr === "string" && addr.startsWith("0x") && addr.length === 42) return addr;
      return null;
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") return null;
      throw e;
    }
  }

  // 1c. Cập nhật wallet address (link wallet từ mobile)
  async setWalletAddress(userId, address, connection = db) {
    if (typeof address !== "string" || !address.match(/^0x[a-fA-F0-9]{40}$/)) return false;
    try {
      const [r] = await connection.execute(
        "UPDATE users SET wallet_address = ? WHERE id = ?",
        [address.toLowerCase(), userId],
      );
      return r.affectedRows > 0;
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") return false;
      throw e;
    }
  }

  // 2. Cập nhật số dư tài khoản (Ví dụ: Nạp tiền hoặc Mua mảnh)
  async updateBalance(userId, amountChange, connection = db) {
    // Sử dụng connection để có thể dùng trong MySQL Transaction
    return await connection.execute(
      "UPDATE users SET balance = balance + ? WHERE id = ?",
      [amountChange, userId],
    );
  }

  // 3. Cộng lãi suất nhảy số (Streaming Dividends)
  // Hàm này được gọi bởi EngineService hằng giây
  async addEarnings(userId, amount) {
    return await db.execute(
      "UPDATE users SET earnings = earnings + ? WHERE id = ?",
      [amount, userId],
    );
  }

  // 3b. Batch: cộng lãi cho nhiều user (scale 1M: ít round-trip DB)
  async addEarningsBatch(updates) {
    if (!Array.isArray(updates) || updates.length === 0) return;
    const CHUNK = 200;
    for (let i = 0; i < updates.length; i += CHUNK) {
      const chunk = updates.slice(i, i + CHUNK);
      const ids = chunk.map((u) => u.userId);
      const caseClauses = chunk.map(() => "WHEN ? THEN ?").join(" ");
      const inPlaceholders = ids.map(() => "?").join(",");
      const params = [];
      chunk.forEach((u) => {
        params.push(Number(u.userId), Number(u.amount));
      });
      params.push(...ids);
      await db.execute(
        `UPDATE users SET earnings = earnings + CASE id ${caseClauses} END WHERE id IN (${inPlaceholders})`,
        params,
      );
    }
  }

  // 4. Lấy danh sách tất cả ID người dùng đang Online (để Engine trả lãi)
  async getAllActiveUserIds() {
    const [rows] = await db.execute(
      "SELECT id FROM users WHERE status = 'ACTIVE'",
    );
    return rows.map((row) => row.id);
  }

  // 5. Kiểm tra khả năng thanh toán (Dùng trước khi thực hiện Trade)
  async canAfford(userId, cost) {
    const [rows] = await db.execute("SELECT balance FROM users WHERE id = ?", [
      userId,
    ]);
    if (!rows.length) return false;
    return parseFloat(rows[0].balance) >= parseFloat(cost);
  }

  // 6. Thống kê tổng quan cho Admin
  async getUserStats() {
    const [rows] = await db.execute(`
            SELECT 
                COUNT(*) as total_users, 
                SUM(balance) as total_vault,
                SUM(earnings) as total_paid_out
            FROM users
        `);
    return rows[0];
  }
}

module.exports = new UserModel();
