const db = require("../config/db");

/**
 * Find and mark price alerts as triggered when current price crosses target.
 * Returns list of { id, user_id, asset_id, target_price, direction } for triggered alerts.
 */
async function checkAndTrigger(assetId, currentPrice) {
  const [rows] = await db.execute(
    `SELECT id, user_id, asset_id, target_price, direction
     FROM price_alerts
     WHERE asset_id = ? AND is_triggered = 0
       AND (
         (direction = 'above' AND target_price <= ?)
         OR (direction = 'below' AND target_price >= ?)
       )`,
    [assetId, currentPrice, currentPrice]
  );
  const triggered = [];
  for (const row of rows) {
    await db.execute(
      "UPDATE price_alerts SET is_triggered = 1, triggered_at = NOW() WHERE id = ?",
      [row.id]
    );
    triggered.push({
      id: row.id,
      user_id: row.user_id,
      asset_id: String(row.asset_id),
      target_price: parseFloat(row.target_price),
      direction: row.direction,
    });
  }
  return triggered;
}

module.exports = { checkAndTrigger };
