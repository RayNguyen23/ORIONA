const db = require("../config/db");

/**
 * Legacy: trajectory completion (DB table bot_trajectories). Not used in public engine.
 */
async function markCompletedForAsset(assetId) {
  const [rows] = await db.execute(
    "SELECT id FROM bot_trajectories WHERE asset_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1",
    [assetId],
  );
  if (rows.length === 0) return;
  await db.execute(
    "UPDATE bot_trajectories SET completed_at = NOW(), is_active = 0 WHERE id = ?",
    [rows[0].id],
  );
}

module.exports = { markCompletedForAsset };
