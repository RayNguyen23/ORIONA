const assetModel = require("../models/assetModel");
const userModel = require("../models/userModel");
const botTrajectoryModel = require("../models/botTrajectoryModel");
const priceAlertModel = require("../models/priceAlertModel");
const { getIO } = require("../config/socket");

/**
 * ORIONA ENGINE SERVICE (THE HEART)
 * Chạy vòng lặp Tick hằng giây để điều tiết giá và trả lãi
 */

const ACTIVITY_LOG_MAX = 150;

class EngineService {
  constructor() {
    this.assets = {}; // Cache dữ liệu tài sản: { id: { price, apy, target, targetEndTime } }
    this.isStarted = false;
    this.activityLog = []; // Recent bot/engine events for admin overview (newest last, capped)
    // Random Walk (Brownian): P_next = P_now + Drift + (Volatility * CurrentPrice * Random); recalc every 1s = 60×/min
    this.volatility = 0.0005; // How "shaky" the price is; increase for more jitter
  }

  logActivity(event, message, data = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      event,
      message,
      ...data,
    };
    this.activityLog.push(entry);
    if (this.activityLog.length > ACTIVITY_LOG_MAX) this.activityLog.shift();
  }

  getActivityLog(limit = 100) {
    const arr = this.activityLog.slice(-limit);
    return arr.reverse(); // Newest first for display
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
        target: null,
        duration: 0,
      };
    });
    this.isStarted = true;
    this.runTickLoop();
    const count = Object.keys(this.assets).length;
    this.logActivity("engine_start", `Engine started with ${count} asset(s)`, { assetCount: count });
  }

  // 2. Ghost Protocol: Random Walk (Brownian) — drift + noise every second; snap to target at end time
  setTarget(assetId, targetPrice, durationMinutes) {
    const id = Number(assetId);
    if (!Number.isFinite(id)) return;
    const asset = this.assets[id];
    if (!asset) {
      console.warn(`[ENGINE] setTarget: asset #${id} not in engine (${Object.keys(this.assets).length} assets). Call syncAssetFromDB first.`);
      return;
    }
    asset.priceMatrix = null;
    asset.priceMatrixEndTime = null;
    const target = parseFloat(targetPrice);
    const durationSec = Math.max(60, (Number(durationMinutes) || 60) * 60);
    asset.target = target;
    asset.targetEndTime = Date.now() + durationSec * 1000;
    this.logActivity("target_set", `Bot target set: asset #${id} $${Number(asset.price).toFixed(4)} → $${Number(target).toFixed(4)} over ${durationSec}s; drift + noise`, {
      assetId: id,
      currentPrice: asset.price,
      targetPrice: target,
      durationSec,
      targetEndTime: asset.targetEndTime,
    });
  }

  // Price matrix: drive price through a sequence of segments; each segment has target_price and duration_minutes
  // matrix = [{ id, target_price, duration_minutes }, ...] — run segment 0 for duration_minutes, then segment 1, etc.
  setPriceMatrix(assetId, matrix) {
    const id = Number(assetId);
    if (!Number.isFinite(id)) return;
    const asset = this.assets[id];
    if (!asset) {
      console.warn(`[ENGINE] setPriceMatrix: asset #${id} not in engine. Call syncAssetFromDB first.`);
      return;
    }
    if (!Array.isArray(matrix) || matrix.length === 0) return;
    const normalized = matrix
      .map((row) => ({
        id: Number(row.id) ?? 0,
        targetPrice: parseFloat(row.target_price ?? row.targetPrice ?? row["target price"]) || 0,
        durationMinutes: Math.max(1, Number(row.duration_minutes ?? row.durationMinutes) || 1),
      }))
      .filter((r) => Number.isFinite(r.targetPrice))
      .sort((a, b) => a.id - b.id);
    if (normalized.length === 0) return;
    asset.target = null;
    asset.targetEndTime = null;
    asset.priceMatrix = normalized;
    asset.priceMatrixSegmentIndex = 0;
    asset.priceMatrixSegmentStartTime = Date.now();
    const totalMin = normalized.reduce((sum, s) => sum + s.durationMinutes, 0);
    this.logActivity("price_matrix_set", `Price matrix: asset #${id} ${normalized.length} segments (${totalMin} min total)`, {
      assetId: id,
      segmentCount: normalized.length,
      totalMinutes: totalMin,
    });
  }

  // Stop bot: clear target and price matrix so price stops moving
  clearTarget(assetId) {
    const id = Number(assetId);
    if (this.assets[id]) {
      const price = this.assets[id].price;
      this.assets[id].target = null;
      this.assets[id].targetEndTime = null;
      this.assets[id].priceMatrix = null;
      this.assets[id].priceMatrixSegmentIndex = null;
      this.assets[id].priceMatrixSegmentStartTime = null;
      this.logActivity("target_cleared", `Bot stopped for asset #${id} (price $${Number(price).toFixed(4)})`, { assetId: id, price });
    }
  }

  // Whether the engine currently has an active target for this asset (for dashboard live state)
  hasActiveTarget(assetId) {
    const a = this.assets[Number(assetId)];
    return !!(a && a.target != null);
  }

  // Clear in-memory assets (e.g. after "Delete all assets"); tick loop will stop writing for them
  clearAssets() {
    this.assets = {};
  }

  // Sync one asset from DB into engine (e.g. after admin adds new asset or sets bot target)
  // Adds asset even if status is not LISTED so setTarget can run when admin sets a target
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
      target: null,
      duration: 0,
    };
    this.logActivity("asset_synced", `Asset #${id} synced into engine (price=$${Number(this.assets[id].price).toFixed(4)})`, { assetId: id, price: this.assets[id].price });
  }

  // 3. Vòng lặp Core Tick (Chạy mỗi 1000ms)
  runTickLoop() {
    let tickCount = 0;
    setInterval(async () => {
      try {
        const io = getIO();
        const updatedPrices = [];
        tickCount += 1;
        const shouldPersistHistory = tickCount % 30 === 0; // Every 30s: avoid DB overflow from enormous price history
        const shouldPruneHistory = tickCount % 120 === 0; // Every 2 min: prune old price_history rows per asset
        const shouldPersistAssets = tickCount % 10 === 0; // Every 10s: update assets table + activity log

        for (const id in this.assets) {
          const asset = this.assets[id];
          if (!asset || typeof asset.price !== "number") continue;

          // A. Price matrix: each segment has target_price and duration_minutes; move toward current segment target, then advance
          if (asset.priceMatrix != null && asset.priceMatrix.length > 0) {
            const now = Date.now();
            const segIndex = asset.priceMatrixSegmentIndex ?? 0;
            const segStart = asset.priceMatrixSegmentStartTime ?? now;
            const segment = asset.priceMatrix[segIndex];
            const durationMs = segment.durationMinutes * 60 * 1000;
            const elapsedMs = now - segStart;

            if (elapsedMs >= durationMs) {
              asset.price = segment.targetPrice;
              if (asset.price < 0.0001) asset.price = 0.0001;
              const nextIndex = segIndex + 1;
              if (nextIndex >= asset.priceMatrix.length) {
                this.logActivity("price_matrix_done", `Asset #${asset.id} price matrix complete → $${Number(asset.price).toFixed(4)}`, { assetId: asset.id, price: asset.price });
                asset.priceMatrix = null;
                asset.priceMatrixSegmentIndex = null;
                asset.priceMatrixSegmentStartTime = null;
              } else {
                asset.priceMatrixSegmentIndex = nextIndex;
                asset.priceMatrixSegmentStartTime = now;
              }
            } else {
              const remainingSec = Math.max(1, (durationMs - elapsedMs) / 1000);
              const drift = (segment.targetPrice - asset.price) / remainingSec;
              const random = (Math.random() - 0.5) * 2;
              const noise = random * this.volatility * asset.price;
              asset.price = asset.price + drift + noise;
              if (asset.price < 0.0001) asset.price = 0.0001;
            }
          }
          // B. Ghost Protocol (single target): price moves randomly; when target TIME is reached, snap to target
          else if (asset.target != null && asset.targetEndTime != null) {
            const now = Date.now();
            const remainingMs = asset.targetEndTime - now;

            if (remainingMs <= 0) {
              asset.price = asset.target;
              const targetPrice = asset.target;
              const targetTime = new Date(asset.targetEndTime).toISOString();
              this.logActivity("target_reached", `Asset #${asset.id} mission complete → price set to $${Number(asset.price).toFixed(4)} at target time`, { assetId: asset.id, price: asset.price, targetPrice, targetTime });
              asset.target = null;
              asset.targetEndTime = null;
              try {
                await botTrajectoryModel.markCompletedForAsset(asset.id);
              } catch (err) {
                console.error("[ENGINE] markCompletedForAsset error:", err.message);
              }
            } else {
              const remainingSec = Math.max(1, remainingMs / 1000);
              const drift = (asset.target - asset.price) / remainingSec;
              const random = (Math.random() - 0.5) * 2;
              const noise = random * this.volatility * asset.price;
              asset.price = asset.price + drift + noise;
              if (asset.price < 0.0001) asset.price = 0.0001;
            }
          }

          updatedPrices.push({ id: asset.id, price: asset.price });

          // B. Price history: every 30s when bot or price matrix active (avoids DB overflow)
          if (shouldPersistHistory && (asset.target != null || asset.priceMatrix != null)) {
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
          // Prune price_history every 2 min so we keep only last N rows per asset
          if (shouldPruneHistory && (asset.target != null || asset.priceMatrix != null)) {
            try {
              await assetModel.prunePriceHistory(asset.id, 2000);
            } catch (err) {
              if (err.errno !== 1452 && err.code !== "ER_NO_REFERENCED_ROW_2") {
                console.error("[ENGINE] prunePriceHistory error:", err.message);
              }
            }
          }

          // C. Price alerts: check when price crosses target (in-app notification via socket)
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

          // D. Assets table + activity log: every 10s
          if (shouldPersistAssets) {
            try {
              await assetModel.updatePrice(asset.id, asset.price);
              if (asset.target != null) {
                this.logActivity("price_updated", `Asset #${asset.id} price → $${Number(asset.price).toFixed(4)} (target $${Number(asset.target).toFixed(4)})`, {
                  assetId: asset.id,
                  price: asset.price,
                  targetPrice: asset.target,
                });
              }
              if (asset.priceMatrix != null && asset.priceMatrix.length > 0) {
                const lastTarget = asset.priceMatrix[asset.priceMatrix.length - 1].targetPrice;
                this.logActivity("price_updated", `Asset #${asset.id} price → $${Number(asset.price).toFixed(4)} (matrix → $${Number(lastTarget).toFixed(4)})`, {
                  assetId: asset.id,
                  price: asset.price,
                });
              }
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
