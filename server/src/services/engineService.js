const assetModel = require("../models/assetModel");
const userModel = require("../models/userModel");
const priceAlertModel = require("../models/priceAlertModel");
const { getIO } = require("../config/socket");

/**
 * ORIONA ENGINE SERVICE
 * Tick loop: sync prices from DB, persist history, broadcast updates, process dividends.
 * No automated price-driving logic in the public codebase.
 */

class EngineService {
  constructor() {
    this.assets = {}; // Cache: { id: { price, apy, ... } }
    this.isStarted = false;
  }

  getActivityLog() {
    return [];
  }

  // 1. Khởi động Engine và nạp dữ liệu từ DB
  async start() {
    if (this.isStarted) return;

    const liveAssets = await assetModel.getAllListed();
    liveAssets.forEach((asset) => {
      const id = Number(asset.id);
      if (!Number.isFinite(id)) return;
      const totalFragments = Math.max(1, parseInt(asset.total_fragments, 10) || 1000);
      this.assets[id] = {
        id,
        price: parseFloat(asset.fragment_price),
        apy: parseFloat(asset.apy),
        totalValue: parseFloat(asset.total_value),
        totalFragments,
        maxFragmentPrice: parseFloat(asset.total_value) / totalFragments,
      };
    });
    this.isStarted = true;
    this.runTickLoop();
  }

  setTarget() {}
  setPriceMatrix() {}
  clearTarget() {}
  hasActiveTarget() {
    return false;
  }

  clearAssets() {
    this.assets = {};
  }

  async syncAssetFromDB(assetId, fragmentPrice, apy) {
    const id = Number(assetId);
    if (!Number.isFinite(id)) return;
    const row = await assetModel.findById(id);
    if (!row) return;
    const totalFragments = Math.max(1, parseInt(row.total_fragments, 10) || 1000);
    const price = Number(fragmentPrice);
    const totalValue = parseFloat(row.total_value);
    this.assets[id] = {
      id,
      price: Number.isFinite(price) ? price : parseFloat(row.fragment_price),
      apy: Number(apy) || parseFloat(row.apy) || 0,
      totalValue,
      totalFragments,
      maxFragmentPrice: totalValue / totalFragments,
    };
  }

  runTickLoop() {
    let tickCount = 0;
    setInterval(async () => {
      try {
        const io = getIO();
        const updatedPrices = [];
        tickCount += 1;
        const shouldPersistHistory = tickCount % 30 === 0;
        const shouldPruneHistory = tickCount % 120 === 0;
        const shouldPersistAssets = tickCount % 10 === 0;

        for (const id in this.assets) {
          const asset = this.assets[id];
          if (!asset || typeof asset.price !== "number") continue;

          updatedPrices.push({ id: asset.id, price: asset.price });

          if (shouldPersistHistory) {
            try {
              await assetModel.logPriceHistory(asset.id, asset.price);
              if (io) io.emit("PRICE_HISTORY_POINT", { assetId: asset.id, price: asset.price, timestamp: Date.now() });
            } catch (err) {
              if (err.errno === 1452 || (err.code === "ER_NO_REFERENCED_ROW_2")) {
                delete this.assets[id];
              } else {
                throw err;
              }
            }
          }
          if (shouldPruneHistory) {
            try {
              await assetModel.prunePriceHistory(asset.id, 2000);
            } catch (err) {
              if (err.errno !== 1452 && err.code !== "ER_NO_REFERENCED_ROW_2") {
                console.error("[ENGINE] prunePriceHistory error:", err.message);
              }
            }
          }

          try {
            const triggered = await priceAlertModel.checkAndTrigger(asset.id, asset.price);
            if (triggered.length > 0 && io) {
              triggered.forEach((t) => {
                io.to(`user_${t.user_id}`).emit("PRICE_ALERT_TRIGGERED", {
                  alert_id: t.id,
                  asset_id: t.asset_id,
                  target_price: t.target_price,
                  direction: t.direction,
                  current_price: asset.price,
                });
              });
            }
          } catch (err) {
            if (err.code !== "ER_NO_SUCH_TABLE") console.error("[ENGINE] price alert check error:", err.message);
          }

          if (shouldPersistAssets) {
            try {
              await assetModel.updatePrice(asset.id, asset.price);
            } catch (err) {
              if (err.errno === 1452 || (err.code === "ER_NO_REFERENCED_ROW_2")) {
                delete this.assets[id];
              } else {
                throw err;
              }
            }
          }
        }

        // 4. Phát sóng giá mới tới TẤT CẢ người dùng (Public)
        if (io) io.emit("MARKET_UPDATE", updatedPrices);

        // 5. Streaming Dividends: Trả lãi cho người dùng Online
        this.processDividends(io);
      } catch (err) {
        console.error("[ENGINE] Tick error:", err.message);
      }
    }, 1000);
  }

  // Cơ chế trả lãi nhảy số hằng giây (batched for 1M users: 1 bulk portfolio read + 1 bulk earnings write)
  async processDividends(io) {
    const connectedSockets = Array.from(io.sockets.sockets.values());
    const userIds = connectedSockets
      .map((s) => s.userId)
      .filter((id) => id != null && id !== undefined);
    if (userIds.length === 0) return;

    // Batch fetch portfolios for all connected users (chunk to avoid huge IN)
    const PORTFOLIO_CHUNK = 5000;
    const portfolioByUser = new Map();
    for (let i = 0; i < userIds.length; i += PORTFOLIO_CHUNK) {
      const chunk = userIds.slice(i, i + PORTFOLIO_CHUNK);
      const rows = await assetModel.getPortfoliosForUserIds(chunk);
      rows.forEach((r) => {
        if (!portfolioByUser.has(r.user_id)) portfolioByUser.set(r.user_id, []);
        portfolioByUser.get(r.user_id).push({ asset_id: r.asset_id, fragment_count: r.fragment_count });
      });
    }

    // Compute per-user gain in memory
    const updates = [];
    const gainByUser = new Map();
    for (const userId of userIds) {
      const portfolio = portfolioByUser.get(userId) || [];
      let totalSecGain = 0;
      portfolio.forEach((item) => {
        const asset = this.assets[item.asset_id];
        if (asset) {
          const ownershipValue = item.fragment_count * asset.price;
          const gain = (ownershipValue * (asset.apy / 100)) / 31536000;
          totalSecGain += gain;
        }
      });
      if (totalSecGain > 0) {
        updates.push({ userId, amount: totalSecGain });
        gainByUser.set(userId, totalSecGain);
      }
    }

    if (updates.length > 0) await userModel.addEarningsBatch(updates);

    // Emit to sockets
    for (const socket of connectedSockets) {
      const userId = socket.userId;
      const secGain = userId != null ? gainByUser.get(userId) : null;
      if (secGain != null && secGain > 0) {
        socket.emit("WALLET_UPDATE", { secGain, timestamp: Date.now() });
      }
    }
  }
}

module.exports = new EngineService();
