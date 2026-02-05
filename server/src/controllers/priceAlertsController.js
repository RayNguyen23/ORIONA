const db = require("../config/db");

exports.list = async (req, res) => {
  const userId = req.userId;
  const { triggered } = req.query; // "true" | "false" | omit for all
  try {
    let sql = `SELECT pa.id, pa.asset_id, pa.target_price, pa.direction, pa.is_triggered, pa.created_at, pa.triggered_at,
                a.name as asset_name, COALESCE(a.obj_path, a.obj_url, '') as asset_image_url
                FROM price_alerts pa
                JOIN assets a ON pa.asset_id = a.id
                WHERE pa.user_id = ?`;
    const params = [userId];
    if (triggered === "true") {
      sql += " AND pa.is_triggered = 1";
    } else if (triggered === "false") {
      sql += " AND pa.is_triggered = 0";
    }
    sql += " ORDER BY pa.is_triggered ASC, pa.created_at DESC";
    const [rows] = await db.execute(sql, params);
    const alerts = rows.map((r) => ({
      id: r.id,
      asset_id: String(r.asset_id),
      asset_name: r.asset_name,
      asset_image_url: r.asset_image_url || "",
      target_price: parseFloat(r.target_price),
      direction: r.direction,
      is_triggered: Boolean(r.is_triggered),
      created_at: r.created_at,
      triggered_at: r.triggered_at,
    }));
    res.json(alerts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching price alerts" });
  }
};

exports.create = async (req, res) => {
  const userId = req.userId;
  const { assetId, targetPrice, direction } = req.body;
  if (!assetId || targetPrice == null || targetPrice === "") {
    return res.status(400).json({ error: "assetId and targetPrice are required" });
  }
  const dir = (direction || "above").toLowerCase() === "below" ? "below" : "above";
  try {
    const [result] = await db.execute(
      "INSERT INTO price_alerts (user_id, asset_id, target_price, direction) VALUES (?, ?, ?, ?)",
      [userId, assetId, parseFloat(targetPrice), dir]
    );
    res.status(201).json({
      success: true,
      id: result.insertId,
      asset_id: String(assetId),
      target_price: parseFloat(targetPrice),
      direction: dir,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error creating price alert" });
  }
};

exports.delete = async (req, res) => {
  const userId = req.userId;
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "id is required" });
  }
  try {
    const [result] = await db.execute(
      "DELETE FROM price_alerts WHERE id = ? AND user_id = ?",
      [id, userId]
    );
    res.json({ success: true, removed: result.affectedRows > 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error deleting price alert" });
  }
};
