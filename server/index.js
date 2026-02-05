/**
 * ORIONA INTEGRATED ENGINE - VERSION 1.1 (FINAL PROTOTYPE)
 * ------------------------------------------------
 * Features:
 * - Fractional Ownership (10M Fragments/Asset)
 * - Ghost Protocol (60% Market Maker Bots)
 * - Trajectory Price Anchoring (Admin Control)
 * - Random Events (Market Volatility & Hazards)
 * - Secure Wallet System (Fixes Undefined Errors)
 * - Full Event Logging (to file and console)
 */

const fs = require("fs");

class OrionaEngine {
  constructor() {
    this.assets = {};
    this.userWallets = {};
    this.users = [];
    this.targetTrajectories = {};
    this.platformRevenue = 0;

    // Configuration
    this.PLATFORM_FEE_RATE = 0.025; // 2.5% fee per transaction
    this.BOT_RATIO = 0.6; // 60% bots, 40% real users
    this.LOG_FILE = "oriona_activity.log";

    // Khởi tạo file log mới
    fs.writeFileSync(
      this.LOG_FILE,
      `--- ORIONA SESSION STARTED: ${new Date().toISOString()} ---\n`,
    );
  }

  // --- UTILS: LOGGING ---
  log(type, message, data = {}) {
    const entry = {
      time: new Date().toLocaleTimeString(),
      type: type.padEnd(15),
      msg: message,
      details: data,
    };
    const logLine = `[${entry.time}] [${entry.type}] ${entry.msg} ${
      Object.keys(data).length ? JSON.stringify(data) : ""
    }\n`;

    fs.appendFileSync(this.LOG_FILE, logLine);
    console.log(logLine.trim());
  }

  // --- MODULE 1: SECURE WALLET MANAGEMENT ---
  /**
   * Đảm bảo ví luôn tồn tại trước khi truy cập để tránh lỗi "TypeError: Cannot read properties of undefined"
   */
  getWallet(userId) {
    if (!this.userWallets[userId]) {
      this.userWallets[userId] = {
        balance: 0,
        earnings: 0,
        portfolio: {}, // assetId: fragmentCount
      };
      this.log("SYSTEM", `Auto-initialized wallet for user: ${userId}`);
    }
    return this.userWallets[userId];
  }

  initializeSystem(totalUsers) {
    const botCount = Math.floor(totalUsers * this.BOT_RATIO);
    for (let i = 0; i < totalUsers; i++) {
      const isBot = i < botCount;
      const uid = isBot
        ? `BOT_${i.toString().padStart(3, "0")}`
        : `USER_${i.toString().padStart(3, "0")}`;

      this.users.push({ id: uid, isBot });
      const wallet = this.getWallet(uid);

      // Cấp vốn ban đầu
      wallet.balance = isBot ? 1000000 : 5000;
    }
    this.log("SYSTEM", "Ghost Protocol Active", {
      totalUsers,
      botCount,
      real: totalUsers - botCount,
    });
  }

  // --- MODULE 2: ASSET & PRICE ANCHORING ---
  createAsset(id, name, value, apy) {
    this.assets[id] = {
      id,
      name,
      totalValue: value,
      totalFragments: 10000000,
      fragmentPrice: value / 10000000,
      startPrice: value / 10000000,
      apy: apy, // Annual Percentage Yield (e.g., 0.18 for 18%)
      lastTick: Date.now(),
    };
    this.log("ASSET", `New Asset Listed: ${name}`, {
      initialPrice: this.assets[id].fragmentPrice,
    });
  }

  setAdminPriceTarget(assetId, targetPrice, durationSec) {
    if (!this.assets[assetId]) return this.log("ERROR", "Asset not found");

    this.targetTrajectories[assetId] = {
      startPrice: this.assets[assetId].fragmentPrice,
      targetPrice: targetPrice,
      duration: durationSec,
      startTime: Date.now(),
    };
    this.log("ADMIN", `Price Anchor Set for ${this.assets[assetId].name}`, {
      target: targetPrice,
      duration: `${durationSec}s`,
    });
  }

  // --- MODULE 3: MARKET DYNAMICS (BOTS & EVENTS) ---
  processMarketTick(assetId) {
    const asset = this.assets[assetId];
    const traj = this.targetTrajectories[assetId];
    if (!traj) return { progress: "0.0" };

    const elapsed = (Date.now() - traj.startTime) / 1000;
    const progress = Math.min(elapsed / traj.duration, 1);

    // 1. Quỹ đạo lý tưởng (Line to target)
    const idealPrice =
      traj.startPrice + (traj.targetPrice - traj.startPrice) * progress;

    // 2. Ghost Protocol Logic: Biến động ngẫu nhiên nhưng có "lực hút" về giá mục tiêu
    const volatility = (Math.random() * 0.006 - 0.003) * asset.fragmentPrice;
    const drift = (idealPrice - asset.fragmentPrice) * 0.35; // Hút về giá lý tưởng 35% mỗi nhịp

    asset.fragmentPrice += volatility + drift;

    // Đảm bảo về đúng giá mục tiêu khi kết thúc thời gian
    if (progress >= 1) asset.fragmentPrice = traj.targetPrice;

    return { progress: (progress * 100).toFixed(1) };
  }

  triggerRandomEvent(assetId) {
    const asset = this.assets[assetId];
    const chance = Math.random();

    if (chance < 0.05) {
      // 5% cơ hội xảy ra sự kiện mỗi giây
      const events = [
        {
          name: "Market Crash",
          multiplier: 0.95,
          msg: "FUD detected! Price dips 5%",
        },
        {
          name: "Viral Hype",
          multiplier: 1.08,
          msg: "Whale mention! Price pumps 8%",
        },
        {
          name: "Maintenance Tax",
          multiplier: 1.0,
          msg: "Asset cleaning fee applied.",
          fee: 10,
        },
      ];
      const evt = events[Math.floor(Math.random() * events.length)];
      asset.fragmentPrice *= evt.multiplier;
      this.log("RANDOM_EVENT", evt.name, { effect: evt.msg });
    }
  }

  // --- MODULE 4: TRADING & DIVIDENDS ---
  invest(userId, assetId, usdAmount) {
    const asset = this.assets[assetId];
    if (!asset) return this.log("ERROR", "Asset not found");

    const wallet = this.getWallet(userId);

    if (wallet.balance < usdAmount) {
      return this.log("TRADE", `Failed: User ${userId} insufficient balance`);
    }

    const count = usdAmount / asset.fragmentPrice;
    const fee = usdAmount * this.PLATFORM_FEE_RATE;

    wallet.balance -= usdAmount;
    wallet.portfolio[assetId] = (wallet.portfolio[assetId] || 0) + count;
    this.platformRevenue += fee;

    this.log("TRADE", `User ${userId} bought fragments`, {
      asset: asset.name,
      fragments: count.toFixed(2),
      fee: fee.toFixed(4),
    });
  }

  updateEarnings(userId) {
    let gained = 0;
    const wallet = this.getWallet(userId);

    for (const assetId in wallet.portfolio) {
      const asset = this.assets[assetId];
      if (!asset) continue;

      const ownershipRatio = wallet.portfolio[assetId] / asset.totalFragments;
      // Công thức: (Tổng giá trị * APY) / số giây trong năm = Lãi mỗi giây cho toàn bộ tài sản
      const rewardPerSecTotal =
        (asset.totalValue * asset.apy) / (365 * 24 * 3600);

      gained += rewardPerSecTotal * ownershipRatio;
    }

    wallet.earnings += gained;
    return gained;
  }
}

// --- EXECUTION SIMULATION (CHẠY THỬ NGHIỆM) ---

const engine = new OrionaEngine();

// 1. Khởi tạo 100 người dùng (60% bot)
engine.initializeSystem(100);

// 2. Tạo tài sản 3.2 triệu USD
engine.createAsset("OR-01", "Golden Oak Villa", 3200000, 0.18);

// 3. Admin đặt mục tiêu giá tăng lên $3.5M (tương đương 0.35/mảnh) trong 300 giây ( 5 phút )
engine.setAdminPriceTarget("OR-01", 0.35, 300);

// 4. Giả lập USER_045 thực hiện đầu tư $1000
engine.invest("USER_045", "OR-01", 1000);

console.log("\n--- ORIONA ENGINE LIVE FEED (Press Ctrl+C to stop) ---\n");

const runtime = setInterval(() => {
  // Cập nhật biến động thị trường (Bot & Trajectory)
  const market = engine.processMarketTick("OR-01");
  engine.triggerRandomEvent("OR-01");

  // Cập nhật lợi nhuận nhảy số theo giây cho User thực tế
  const secGain = engine.updateEarnings("USER_045");
  const wallet = engine.getWallet("USER_045");

  // Hiển thị kết quả ra màn hình Console (Ghi đè dòng cũ)
  process.stdout.write(
    `\r[Progress: ${market.progress}%] ` +
      `Price: $${engine.assets["OR-01"].fragmentPrice.toFixed(6)} | ` +
      `User_045 Earnings: $${wallet.earnings.toFixed(6)} (+$${secGain.toFixed(7)}/s) | ` +
      `Revenue: $${engine.platformRevenue.toFixed(2)}`,
  );

  // Khi đạt mục tiêu 100%
  if (parseFloat(market.progress) >= 100) {
    clearInterval(runtime);
    console.log("\n\n--- TARGET REACHED. SUMMARY ---");
    console.log(
      `Final Price: $${engine.assets["OR-01"].fragmentPrice.toFixed(6)}`,
    );
    console.log(
      `Total Platform Revenue: $${engine.platformRevenue.toFixed(2)}`,
    );
    console.log(`Check ${engine.LOG_FILE} for full history.`);
  }
}, 1000); // Chạy mỗi 1 giây
