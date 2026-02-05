const db = require("../config/db");

exports.getProfile = async (req, res) => {
  const userId = req.userId;

  try {
    let [users];
    try {
      [users] = await db.execute(
        "SELECT id, email, balance, earnings, role, created_at, wallet_address FROM users WHERE id = ?",
        [userId]
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR") {
        [users] = await db.execute(
          "SELECT id, email, balance, earnings, role, created_at FROM users WHERE id = ?",
          [userId]
        );
        if (users[0]) users[0].wallet_address = null;
      } else throw e;
    }

    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = users[0];

    // Get portfolio stats
    const [fragments] = await db.execute(
      `SELECT uf.fragment_count, a.fragment_price, a.apy 
       FROM portfolios uf 
       JOIN assets a ON uf.asset_id = a.id 
       WHERE uf.user_id = ?`,
      [userId]
    );

    let totalValue = 0;
    let totalYield = 0;
    fragments.forEach((frag) => {
      const value = parseFloat(frag.fragment_count || 0) * parseFloat(frag.fragment_price || 0);
      totalValue += value;
      totalYield += value * (parseFloat(frag.apy || 0) / 100);
    });

    // Calculate XP and level (simplified)
    const xp = Math.floor(totalValue / 10) + Math.floor(user.earnings || 0);
    const level = Math.floor(xp / 1000) + 1;

    // Get today's and yesterday's earnings (simplified)
    const [todayEarnings] = await db.execute(
      `SELECT SUM(amount) as total FROM transactions 
       WHERE user_id = ? AND DATE(created_at) = CURDATE() AND type = 'DIVIDEND'`,
      [userId]
    );

    const [yesterdayEarnings] = await db.execute(
      `SELECT SUM(amount) as total FROM transactions 
       WHERE user_id = ? AND DATE(created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND type = 'DIVIDEND'`,
      [userId]
    );

    const profile = {
      id: user.id,
      email: user.email,
      wallet_balance: parseFloat(user.balance || 0),
      wallet_address: user.wallet_address || null,
      total_yield_rate: totalValue > 0 ? (totalYield / totalValue) * 100 : 0,
      xp: xp,
      level: level,
      rank_percentile: 50, // TODO: Calculate actual percentile
      todays_earnings: parseFloat(todayEarnings[0]?.total || 0),
      yesterdays_earnings: parseFloat(yesterdayEarnings[0]?.total || 0),
      earnings_sparkline: [0.5, 0.6, 0.55, 0.7, 0.8, 0.87], // TODO: Calculate from history
      created_at: user.created_at,
      updated_at: new Date().toISOString(),
    };

    res.json(profile);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching profile" });
  }
};

exports.updateProfile = async (req, res) => {
  const userId = req.userId;
  const updates = req.body;

  try {
    // Only allow updating certain fields
    const allowedFields = ["balance", "wallet_address"];
    const updateFields = [];
    const values = [];

    for (const field of allowedFields) {
      if (updates[field] === undefined) continue;
      if (field === "wallet_address") {
        const addr = updates[field];
        if (addr !== null && typeof addr !== "string") continue;
        if (typeof addr === "string" && !addr.match(/^0x[a-fA-F0-9]{40}$/)) {
          return res.status(400).json({ error: "Invalid wallet address (0x + 40 hex)" });
        }
      }
      updateFields.push(`${field} = ?`);
      values.push(field === "wallet_address" && typeof updates[field] === "string"
        ? updates[field].toLowerCase()
        : updates[field]);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    values.push(userId);
    try {
      await db.execute(
        `UPDATE users SET ${updateFields.join(", ")} WHERE id = ?`,
        values
      );
    } catch (e) {
      if (e?.code === "ER_BAD_FIELD_ERROR" && updateFields.some((f) => f.startsWith("wallet_address"))) {
        return res.status(400).json({ error: "Wallet linking not available" });
      }
      throw e;
    }

    res.json({ success: true, message: "Profile updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error updating profile" });
  }
};
