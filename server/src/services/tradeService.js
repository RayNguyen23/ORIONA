const db = require("../config/db");
const assetModel = require("../models/assetModel");
const userModel = require("../models/userModel");
const engineService = require("./engineService");

/**
 * ORIONA TRADE SERVICE
 * Xử lý mua/bán phân mảnh tài sản với độ an toàn tài chính tuyệt đối
 */

class TradeService {
  // 1. Thực hiện lệnh MUA (Buy fragments)
  async buyAsset(userId, assetId, usdAmount) {
    const connection = await db.getConnection();
    await connection.beginTransaction(); // Bắt đầu giao dịch an toàn

    try {
      // Lấy giá thời thực từ Engine (để khớp lệnh chính xác nhất)
      const livePrice = engineService.assets[assetId].price;
      const fragmentCount = usdAmount / livePrice;
      const fee = usdAmount * 0.025; // Phí sàn 2.5%
      const totalCost = usdAmount + fee;

      // Kiểm tra số dư người dùng
      const [user] = await connection.execute(
        "SELECT balance FROM users WHERE id = ? FOR UPDATE",
        [userId],
      );
      if (user[0].balance < totalCost) {
        throw new Error(
          "Số dư không đủ để thực hiện giao dịch (bao gồm phí 2.5%)",
        );
      }

      // A. Trừ tiền người dùng
      await connection.execute(
        "UPDATE users SET balance = balance - ? WHERE id = ?",
        [totalCost, userId],
      );

      // B. Cộng phân mảnh vào Portfolio
      await connection.execute(
        `INSERT INTO portfolios (user_id, asset_id, fragment_count) 
                 VALUES (?, ?, ?) 
                 ON DUPLICATE KEY UPDATE fragment_count = fragment_count + ?`,
        [userId, assetId, fragmentCount, fragmentCount],
      );

      // C. Ghi Log giao dịch (Money In/Out Report)
      await connection.execute(
        `INSERT INTO transactions (user_id, asset_id, type, amount, fee, status) 
                 VALUES (?, ?, 'BUY', ?, ?, 'COMPLETED')`,
        [userId, assetId, usdAmount, fee],
      );

      await connection.commit(); // Hoàn tất giao dịch
      return { success: true, fragments: fragmentCount, price: livePrice };
    } catch (err) {
      await connection.rollback(); // Hủy bỏ mọi thay đổi nếu có lỗi
      throw err;
    } finally {
      connection.release();
    }
  }

  // 2. Thực hiện lệnh BÁN (Sell fragments)
  async sellAsset(userId, assetId, fragmentCount) {
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
      const livePrice = engineService.assets[assetId].price;
      const totalCredit = fragmentCount * livePrice;
      const fee = totalCredit * 0.025;
      const netAmount = totalCredit - fee;

      // Kiểm tra xem người dùng có đủ số mảnh để bán không
      const [portfolio] = await connection.execute(
        "SELECT fragment_count FROM portfolios WHERE user_id = ? AND asset_id = ? FOR UPDATE",
        [userId, assetId],
      );

      if (!portfolio.length || portfolio[0].fragment_count < fragmentCount) {
        throw new Error("Bạn không có đủ số mảnh để bán");
      }

      // A. Trừ phân mảnh trong Portfolio
      await connection.execute(
        "UPDATE portfolios SET fragment_count = fragment_count - ? WHERE user_id = ? AND asset_id = ?",
        [fragmentCount, userId, assetId],
      );

      // B. Cộng tiền vào ví Balance
      await connection.execute(
        "UPDATE users SET balance = balance + ? WHERE id = ?",
        [netAmount, userId],
      );

      // C. Ghi Log giao dịch
      await connection.execute(
        `INSERT INTO transactions (user_id, asset_id, type, amount, fee, status) 
                 VALUES (?, ?, 'SELL', ?, ?, 'COMPLETED')`,
        [userId, assetId, netAmount, fee],
      );

      await connection.commit();
      return { success: true, amount: netAmount };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}

module.exports = new TradeService();
