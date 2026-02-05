const db = require("../config/db");
const { getIO } = require("../config/socket");
const blockchainSync = require("../services/blockchainSync");

exports.buyFragments = async (req, res) => {
  const userId = req.userId;
  const { assetId, quantity } = req.body;

  if (!assetId || !quantity || quantity <= 0) {
    return res.status(400).json({ error: "Invalid assetId or quantity" });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Get asset details
    const [assets] = await connection.execute(
      "SELECT * FROM assets WHERE id = ?",
      [assetId]
    );

    if (assets.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Asset not found" });
    }

    const asset = assets[0];

    // Cap fragment price to total_value / total_fragments (same as sell) so buy cost is never inflated
    const rawPrice = parseFloat(asset.fragment_price);
    const totalValue = parseFloat(asset.total_value);
    const totalFragments = Math.max(1, parseInt(asset.total_fragments, 10) || 1000);
    const maxFragmentPrice = totalValue / totalFragments;
    const effectivePrice = Math.min(rawPrice, maxFragmentPrice);

    // Available fragments: use total_fragments from DB so it's correct even if fragment_price was corrupted
    const [sold] = await connection.execute(
      "SELECT SUM(fragment_count) as total_sold FROM portfolios WHERE asset_id = ?",
      [assetId]
    );
    const soldCount = parseFloat(sold[0]?.total_sold || 0);
    const availableFragments = Math.max(0, totalFragments - soldCount);

    if (availableFragments < quantity) {
      await connection.rollback();
      return res.status(400).json({ error: "Not enough fragments available" });
    }

    // Calculate costs using capped price
    const totalPrice = quantity * effectivePrice;
    const fee = totalPrice * 0.025;
    const totalCost = totalPrice + fee;

    // Check user balance
    const [users] = await connection.execute(
      "SELECT balance FROM users WHERE id = ?",
      [userId]
    );

    if (users.length === 0 || parseFloat(users[0].balance) < totalCost) {
      await connection.rollback();
      return res.status(400).json({ error: "Insufficient balance" });
    }

    // Asset available fragments are calculated dynamically, no need to update

    // Update or create portfolio entry
    const [existing] = await connection.execute(
      "SELECT * FROM portfolios WHERE user_id = ? AND asset_id = ?",
      [userId, assetId]
    );

    if (existing.length > 0) {
      await connection.execute(
        `UPDATE portfolios 
         SET fragment_count = fragment_count + ?
         WHERE user_id = ? AND asset_id = ?`,
        [quantity, userId, assetId]
      );
    } else {
      await connection.execute(
        `INSERT INTO portfolios (user_id, asset_id, fragment_count) 
         VALUES (?, ?, ?)`,
        [userId, assetId, quantity]
      );
    }

    // Update user balance
    await connection.execute(
      "UPDATE users SET balance = balance - ? WHERE id = ?",
      [totalCost, userId]
    );

    // Create transaction record
    await connection.execute(
      `INSERT INTO transactions (user_id, asset_id, type, amount, fee, status) 
       VALUES (?, ?, 'BUY', ?, ?, 'COMPLETED')`,
      [userId, assetId, totalPrice, fee]
    );

    await connection.commit();

    try {
      const [rows] = await connection.execute("SELECT balance FROM users WHERE id = ?", [userId]);
      const balance = rows[0] ? parseFloat(rows[0].balance) : 0;
      const io = getIO();
      io.to(`user_${userId}`).emit("BALANCE_UPDATE", { balance });
    } catch (e) {
      /* ignore */
    }

    if (blockchainSync.BLOCKCHAIN_ENABLED) {
      blockchainSync.afterBuy(userId, assetId, quantity).catch((e) => {
        console.error("[BLOCKCHAIN] afterBuy error:", e.message);
      });
    }

    res.json({
      success: true,
      message: `Purchased ${quantity} fragments`,
      transaction: {
        assetId,
        quantity,
        totalPrice,
        fee,
        totalCost,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error(err);
    res.status(500).json({ error: "Error processing purchase" });
  } finally {
    connection.release();
  }
};

exports.sellFragments = async (req, res) => {
  const userId = req.userId;
  const { assetId, quantity } = req.body;

  if (!assetId || !quantity || quantity <= 0) {
    return res.status(400).json({ error: "Invalid assetId or quantity" });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Check user has enough fragments
    const [portfolio] = await connection.execute(
      "SELECT * FROM portfolios WHERE user_id = ? AND asset_id = ?",
      [userId, assetId]
    );

    if (portfolio.length === 0 || portfolio[0].fragment_count < quantity) {
      await connection.rollback();
      return res.status(400).json({ error: "Insufficient fragments" });
    }

    // Get asset details
    const [assets] = await connection.execute(
      "SELECT * FROM assets WHERE id = ?",
      [assetId]
    );

    if (assets.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Asset not found" });
    }

    const asset = assets[0];

    // Use fragment price for sell, but cap to implied max (total_value / total_fragments)
    // so we never credit more than one fragment's fair share (prevents engine/ghost bug
    // where fragment_price was overwritten with total_value and user received millions)
    const rawPrice = parseFloat(asset.fragment_price);
    const totalValue = parseFloat(asset.total_value);
    const totalFragments = Math.max(1, parseInt(asset.total_fragments, 10) || 1000);
    const maxFragmentPrice = totalValue / totalFragments;
    const effectivePrice = Math.min(rawPrice, maxFragmentPrice);

    // Calculate proceeds using capped price
    const totalPrice = quantity * effectivePrice;
    const fee = totalPrice * 0.025;
    const netProceeds = totalPrice - fee;

    // Update portfolio
    await connection.execute(
      "UPDATE portfolios SET fragment_count = fragment_count - ? WHERE user_id = ? AND asset_id = ?",
      [quantity, userId, assetId]
    );

    // Remove portfolio entry if fragments reach 0
    await connection.execute(
      "DELETE FROM portfolios WHERE user_id = ? AND asset_id = ? AND fragment_count = 0",
      [userId, assetId]
    );

    // Asset available fragments are calculated dynamically, no need to update

    // Update user balance
    await connection.execute(
      "UPDATE users SET balance = balance + ? WHERE id = ?",
      [netProceeds, userId]
    );

    // Create transaction record
    await connection.execute(
      `INSERT INTO transactions (user_id, asset_id, type, amount, fee, status) 
       VALUES (?, ?, 'SELL', ?, ?, 'COMPLETED')`,
      [userId, assetId, totalPrice, fee]
    );

    await connection.commit();

    try {
      const [rows] = await connection.execute("SELECT balance FROM users WHERE id = ?", [userId]);
      const balance = rows[0] ? parseFloat(rows[0].balance) : 0;
      const io = getIO();
      io.to(`user_${userId}`).emit("BALANCE_UPDATE", { balance });
    } catch (e) {
      /* ignore */
    }

    if (blockchainSync.BLOCKCHAIN_ENABLED) {
      blockchainSync.afterSell(userId, assetId, quantity).catch((e) => {
        console.error("[BLOCKCHAIN] afterSell error:", e.message);
      });
    }

    res.json({
      success: true,
      message: `Sold ${quantity} fragments`,
      transaction: {
        assetId,
        quantity,
        totalPrice,
        fee,
        netProceeds,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error(err);
    res.status(500).json({ error: "Error processing sale" });
  } finally {
    connection.release();
  }
};
