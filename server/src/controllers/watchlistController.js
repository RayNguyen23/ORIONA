const db = require("../config/db");

exports.list = async (req, res) => {
  const userId = req.userId;
  try {
    const [rows] = await db.execute(
      `SELECT uf.asset_id, uf.created_at
       FROM user_favorites uf
       WHERE uf.user_id = ?
       ORDER BY uf.created_at DESC`,
      [userId]
    );
    const assetIds = rows.map((r) => r.asset_id);
    res.json({ asset_ids: assetIds, favorites: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching watchlist" });
  }
};

exports.add = async (req, res) => {
  const userId = req.userId;
  const { assetId } = req.body;
  if (!assetId) {
    return res.status(400).json({ error: "assetId is required" });
  }
  try {
    await db.execute(
      "INSERT IGNORE INTO user_favorites (user_id, asset_id) VALUES (?, ?)",
      [userId, assetId]
    );
    res.json({ success: true, asset_id: String(assetId) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error adding to watchlist" });
  }
};

exports.remove = async (req, res) => {
  const userId = req.userId;
  const { assetId } = req.params;
  if (!assetId) {
    return res.status(400).json({ error: "assetId is required" });
  }
  try {
    const [result] = await db.execute(
      "DELETE FROM user_favorites WHERE user_id = ? AND asset_id = ?",
      [userId, assetId]
    );
    res.json({ success: true, removed: result.affectedRows > 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error removing from watchlist" });
  }
};

exports.check = async (req, res) => {
  const userId = req.userId;
  const { assetId } = req.params;
  if (!assetId) {
    return res.status(400).json({ error: "assetId is required" });
  }
  try {
    const [rows] = await db.execute(
      "SELECT 1 FROM user_favorites WHERE user_id = ? AND asset_id = ?",
      [userId, assetId]
    );
    res.json({ is_favorite: rows.length > 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error checking watchlist" });
  }
};
