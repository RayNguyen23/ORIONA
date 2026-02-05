const db = require("../config/db");

exports.getMarketStats = async (req, res) => {
  try {
    // Calculate total TVL (Total Value Locked)
    const [tvlResult] = await db.execute(
      `SELECT SUM(p.fragment_count * a.fragment_price) as total_tvl
       FROM portfolios p
       JOIN assets a ON p.asset_id = a.id`
    );

    // Calculate 24h volume
    const [volumeResult] = await db.execute(
      `SELECT SUM(amount) as volume_24h
       FROM transactions
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
       AND status = 'COMPLETED'`
    );

    // Calculate 24h fees
    const [feesResult] = await db.execute(
      `SELECT SUM(fee) as fees_24h
       FROM transactions
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
       AND status = 'COMPLETED'`
    );

    // Count trades in last hour
    const [tradesResult] = await db.execute(
      `SELECT COUNT(*) as trades_last_hour
       FROM transactions
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
       AND status = 'COMPLETED'`
    );

    // Count active users (users with transactions in last 24h)
    const [usersResult] = await db.execute(
      `SELECT COUNT(DISTINCT user_id) as active_users
       FROM transactions
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
    );

    const stats = {
      id: "market_stats_1",
      timestamp: new Date().toISOString(),
      total_tvl: parseFloat(tvlResult[0]?.total_tvl || 0),
      volume_24h: parseFloat(volumeResult[0]?.volume_24h || 0),
      fees_24h: parseFloat(feesResult[0]?.fees_24h || 0),
      trades_last_hour: parseInt(tradesResult[0]?.trades_last_hour || 0),
      active_users: parseInt(usersResult[0]?.active_users || 0),
    };

    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching market stats" });
  }
};

exports.getTrendingAssets = async (req, res) => {
  try {
    const [assets] = await db.execute(
      `SELECT * FROM assets 
       WHERE status = 'LISTED'
       ORDER BY apy DESC, created_at DESC
       LIMIT 5`
    );

    const formatted = assets.map((asset) => {
      const totalFragments = Math.floor(parseFloat(asset.total_value) / parseFloat(asset.fragment_price));
      return {
        id: asset.id.toString(),
        name: asset.name,
        description: asset.description || '',
        image_url: asset.obj_path || asset.obj_url || '',
        total_value: parseFloat(asset.total_value),
        fragment_price: parseFloat(asset.fragment_price),
        total_fragments: totalFragments,
        available_fragments: totalFragments, // TODO: Calculate from portfolios
        base_yield_percent: parseFloat(asset.apy),
        current_yield_percent: parseFloat(asset.apy),
        category: 'digital',
        created_at: asset.created_at,
        priceChange24h: (Math.random() - 0.3) * 10, // TODO: Calculate from price history
        tradeVolume24h: Math.random() * 100000, // TODO: Calculate from transactions
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching trending assets" });
  }
};

exports.getWhaleActivity = async (req, res) => {
  try {
    // Get large transactions (whale activity)
    let activities;
    try {
      [activities] = await db.execute(
        `SELECT 
          t.id,
          t.user_id,
          t.asset_id,
          t.type,
          t.amount as total_value,
          t.created_at,
          a.name as asset_name,
          COALESCE(a.obj_path, a.obj_url, '') as asset_image_url
        FROM transactions t
        LEFT JOIN assets a ON t.asset_id = a.id
        WHERE (t.type = 'BUY' OR t.type = 'SELL')
        AND t.amount >= 1000
        AND t.status = 'COMPLETED'
        ORDER BY t.created_at DESC
        LIMIT 10`
      );
    } catch (err) {
      // Fallback if obj_url doesn't exist
      if (err.code === 'ER_BAD_FIELD_ERROR' && (err.message.includes('obj_url') || err.sqlMessage?.includes('obj_url'))) {
        [activities] = await db.execute(
          `SELECT 
            t.id,
            t.user_id,
            t.asset_id,
            t.type,
            t.amount as total_value,
            t.created_at,
            a.name as asset_name,
            COALESCE(a.obj_path, '') as asset_image_url
          FROM transactions t
          LEFT JOIN assets a ON t.asset_id = a.id
          WHERE (t.type = 'BUY' OR t.type = 'SELL')
          AND t.amount >= 1000
          AND t.status = 'COMPLETED'
          ORDER BY t.created_at DESC
          LIMIT 10`
        );
      } else {
        throw err;
      }
    }

    const formatted = activities.map((activity) => ({
      id: activity.id,
      user_id: activity.user_id,
      asset_id: activity.asset_id,
      action: activity.type.toLowerCase() === 'buy' ? 'buy' : 'sell',
      fragments: 0, // Not stored in current schema
      total_value: parseFloat(activity.total_value),
      created_at: activity.created_at,
      asset: activity.asset_id
        ? {
            id: activity.asset_id.toString(),
            name: activity.asset_name,
            image_url: activity.asset_image_url || '',
          }
        : null,
    }));

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching whale activity" });
  }
};
