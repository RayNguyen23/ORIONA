const db = require("../config/db");
const assetModel = require("../models/assetModel");

exports.getUserFragments = async (req, res) => {
  const userId = req.userId;

    try {
    // Try to get updated_at and drip_enabled, fallback if columns don't exist
    let fragments;
    try {
      [fragments] = await db.execute(
        `SELECT 
          uf.id,
          uf.user_id,
          uf.asset_id,
          uf.fragment_count as fragments_owned,
          COALESCE(uf.purchase_price_avg, a.fragment_price) as purchase_price_avg,
          COALESCE(uf.drip_enabled, 0) as drip_enabled,
          uf.updated_at,
          a.id as asset_id,
          a.name,
          a.description,
          COALESCE(a.obj_path, a.obj_url, '') as image_url,
          a.total_value,
          a.fragment_price,
          a.apy as current_yield_percent,
          a.status,
          a.created_at as asset_created_at
        FROM portfolios uf
        JOIN assets a ON uf.asset_id = a.id
        WHERE uf.user_id = ? AND a.status = 'LISTED'
        ORDER BY uf.fragment_count DESC`,
        [userId]
      );
    } catch (err) {
      // Fallback if updated_at or obj_url column doesn't exist
      if (err.code === 'ER_BAD_FIELD_ERROR') {
        if (err.message.includes('updated_at') || err.sqlMessage?.includes('updated_at')) {
          // Try with NOW() for updated_at
          try {
            [fragments] = await db.execute(
              `SELECT 
                uf.id,
                uf.user_id,
                uf.asset_id,
                uf.fragment_count as fragments_owned,
                NOW() as updated_at,
                a.id as asset_id,
                a.name,
                a.description,
                COALESCE(a.obj_path, a.obj_url, '') as image_url,
                a.total_value,
                a.fragment_price,
                a.apy as current_yield_percent,
                a.status,
                a.created_at as asset_created_at
              FROM portfolios uf
              JOIN assets a ON uf.asset_id = a.id
              WHERE uf.user_id = ? AND a.status = 'LISTED'
              ORDER BY uf.fragment_count DESC`,
              [userId]
            );
          } catch (err2) {
            // If obj_url doesn't exist, use only obj_path
            if (err2.code === 'ER_BAD_FIELD_ERROR' && (err2.message.includes('obj_url') || err2.sqlMessage?.includes('obj_url'))) {
              [fragments] = await db.execute(
                `SELECT 
                  uf.id,
                  uf.user_id,
                  uf.asset_id,
                  uf.fragment_count as fragments_owned,
                  NOW() as updated_at,
                  a.id as asset_id,
                  a.name,
                  a.description,
                  COALESCE(a.obj_path, '') as image_url,
                  a.total_value,
                  a.fragment_price,
                  a.apy as current_yield_percent,
                  a.status,
                  a.created_at as asset_created_at
                FROM portfolios uf
                JOIN assets a ON uf.asset_id = a.id
                WHERE uf.user_id = ? AND a.status = 'LISTED'
                ORDER BY uf.fragment_count DESC`,
                [userId]
              );
            } else {
              throw err2;
            }
          }
        } else if (err.message.includes('obj_url') || err.sqlMessage?.includes('obj_url')) {
          // obj_url doesn't exist, use only obj_path
          [fragments] = await db.execute(
            `SELECT 
              uf.id,
              uf.user_id,
              uf.asset_id,
              uf.fragment_count as fragments_owned,
              COALESCE(uf.updated_at, NOW()) as updated_at,
              a.id as asset_id,
              a.name,
              a.description,
              COALESCE(a.obj_path, '') as image_url,
              a.total_value,
              a.fragment_price,
              a.apy as current_yield_percent,
              a.status,
              a.created_at as asset_created_at
            FROM portfolios uf
            JOIN assets a ON uf.asset_id = a.id
            WHERE uf.user_id = ? AND a.status = 'LISTED'
            ORDER BY uf.fragment_count DESC`,
            [userId]
          );
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    const formatted = fragments.map((frag) => ({
      id: frag.id,
      user_id: frag.user_id,
      asset_id: frag.asset_id,
      fragments_owned: parseFloat(frag.fragments_owned || 0),
      purchase_price_avg: parseFloat(frag.purchase_price_avg ?? frag.fragment_price),
      drip_enabled: !!(frag.drip_enabled != null && frag.drip_enabled !== 0),
      created_at: frag.updated_at,
      updated_at: frag.updated_at,
      asset: {
        id: frag.asset_id,
        name: frag.name,
        description: frag.description || '',
        image_url: frag.image_url || '',
        total_value: parseFloat(frag.total_value),
        fragment_price: parseFloat(frag.fragment_price),
        total_fragments: Math.floor(parseFloat(frag.total_value) / parseFloat(frag.fragment_price)),
        available_fragments: Math.floor(parseFloat(frag.total_value) / parseFloat(frag.fragment_price)),
        base_yield_percent: parseFloat(frag.current_yield_percent),
        current_yield_percent: parseFloat(frag.current_yield_percent),
        category: 'digital',
        created_at: frag.asset_created_at,
      },
    }));

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching user fragments" });
  }
};

exports.setDrip = async (req, res) => {
  const userId = req.userId;
  const { assetId, enabled } = req.body;
  if (assetId == null || typeof enabled !== "boolean") {
    return res.status(400).json({ error: "assetId and enabled (boolean) required" });
  }
  const aid = parseInt(String(assetId), 10);
  if (!Number.isFinite(aid)) {
    return res.status(400).json({ error: "Invalid assetId" });
  }
  try {
    const updated = await assetModel.setDrip(userId, aid, enabled);
    if (!updated) {
      return res.status(404).json({ error: "No portfolio entry for this asset" });
    }
    res.json({ success: true, drip_enabled: enabled });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error updating DRIP setting" });
  }
};
