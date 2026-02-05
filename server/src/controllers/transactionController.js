const db = require("../config/db");

exports.getTransactions = async (req, res) => {
  const userId = req.userId;
  const { limit = 100, offset = 0, type, from_date, to_date } = req.query;

  const conditions = ["t.user_id = ?"];
  const params = [userId];
  if (type && String(type).trim()) {
    conditions.push("t.type = ?");
    params.push(String(type).trim().toUpperCase());
  }
  if (from_date && String(from_date).trim()) {
    conditions.push("t.created_at >= ?");
    params.push(String(from_date).trim());
  }
  if (to_date && String(to_date).trim()) {
    conditions.push("t.created_at <= ?");
    params.push(String(to_date).trim());
  }
  const whereClause = conditions.join(" AND ");
  params.push(parseInt(limit), parseInt(offset));

  try {
    let transactions;
    try {
      [transactions] = await db.execute(
        `SELECT 
          t.id,
          t.user_id,
          t.asset_id,
          t.type,
          t.amount,
          t.fee,
          t.status,
          t.created_at,
          a.id as asset_id,
          a.name as asset_name,
          COALESCE(a.obj_path, a.obj_url, '') as asset_image_url
        FROM transactions t
        LEFT JOIN assets a ON t.asset_id = a.id
        WHERE ${whereClause}
        ORDER BY t.created_at DESC
        LIMIT ? OFFSET ?`,
        params
      );
    } catch (err) {
      // Fallback if obj_url doesn't exist
      if (err.code === 'ER_BAD_FIELD_ERROR' && (err.message.includes('obj_url') || err.sqlMessage?.includes('obj_url'))) {
        [transactions] = await db.execute(
          `SELECT 
            t.id,
            t.user_id,
            t.asset_id,
            t.type,
            t.amount,
            t.fee,
            t.status,
            t.created_at,
            a.id as asset_id,
            a.name as asset_name,
            COALESCE(a.obj_path, '') as asset_image_url
          FROM transactions t
          LEFT JOIN assets a ON t.asset_id = a.id
          WHERE ${whereClause}
          ORDER BY t.created_at DESC
          LIMIT ? OFFSET ?`,
          params
        );
      } else {
        throw err;
      }
    }

    const formatted = transactions.map((t) => ({
      id: t.id,
      user_id: t.user_id,
      asset_id: t.asset_id,
      type: t.type.toLowerCase(),
      fragments: 0, // Not stored in current schema
      price_per_fragment: 0,
      total_amount: parseFloat(t.amount || 0),
      fee: parseFloat(t.fee || 0),
      created_at: t.created_at,
      asset: t.asset_id
        ? {
            id: t.asset_id.toString(),
            name: t.asset_name,
            image_url: t.asset_image_url || '',
          }
        : null,
    }));

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching transactions" });
  }
};
