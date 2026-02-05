const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const readline = require("readline");
const engineService = require("../services/engineService");

/** Max lines for OBJ preview (avoids loading 1.6M+ line files on mobile). Default 150000. */
const DEFAULT_MAX_PREVIEW_LINES = 150000;
const ABSOLUTE_MAX_PREVIEW_LINES = 500000;

/**
 * ORIONA ASSET CONTROLLER
 * Phục vụ dữ liệu tài sản cho người dùng và hiển thị biểu đồ
 */

// 1. Lấy danh sách tất cả tài sản đang niêm yết (search, category, sort)
exports.getAllAssets = async (req, res) => {
  try {
    const { search, category, sort } = req.query;
    const conditions = ["status = 'LISTED'"];
    const params = [];
    if (search && String(search).trim()) {
      conditions.push("(name LIKE ? OR description LIKE ?)");
      const term = `%${String(search).trim()}%`;
      params.push(term, term);
    }
    if (category && String(category).trim()) {
      conditions.push("COALESCE(category, 'digital') = ?");
      params.push(String(category).trim());
    }
    const whereClause = conditions.join(" AND ");
    const [assets] = await db.execute(
      `SELECT * FROM assets WHERE ${whereClause} ORDER BY created_at DESC`,
      params
    );

    // Hợp nhất với giá Real-time từ Engine (vì giá trong DB có thể trễ)
    let liveAssets = assets.map((asset) => {
      const totalFragments = Math.floor(parseFloat(asset.total_value) / parseFloat(asset.fragment_price));
      return {
        id: asset.id.toString(),
        name: asset.name,
        description: asset.description || '',
        image_url: asset.obj_path || asset.obj_url || '',
        total_value: parseFloat(asset.total_value),
        fragment_price: parseFloat(engineService.assets[asset.id]?.price || asset.fragment_price),
        total_fragments: totalFragments,
        available_fragments: totalFragments,
        base_yield_percent: parseFloat(asset.apy),
        current_yield_percent: parseFloat(asset.apy),
        category: asset.category || 'digital',
        created_at: asset.created_at,
      };
    });

    const sortKey = String(sort || '').toLowerCase();
    if (sortKey === 'price_asc') liveAssets.sort((a, b) => a.fragment_price - b.fragment_price);
    else if (sortKey === 'price_desc') liveAssets.sort((a, b) => b.fragment_price - a.fragment_price);
    else if (sortKey === 'yield_asc') liveAssets.sort((a, b) => a.current_yield_percent - b.current_yield_percent);
    else if (sortKey === 'yield_desc') liveAssets.sort((a, b) => b.current_yield_percent - a.current_yield_percent);
    else if (sortKey === 'available_asc') liveAssets.sort((a, b) => a.available_fragments - b.available_fragments);
    else if (sortKey === 'available_desc') liveAssets.sort((a, b) => b.available_fragments - a.available_fragments);
    else if (sortKey === 'name_asc') liveAssets.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    else if (sortKey === 'name_desc') liveAssets.sort((a, b) => (b.name || '').localeCompare(a.name || ''));

    res.json(liveAssets);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Không thể lấy danh sách tài sản" });
  }
};

// 2. Lấy thông tin chi tiết một tài sản & Lịch sử giá (để vẽ Chart)
exports.getAssetDetails = async (req, res) => {
  const { id } = req.params;
  try {
    const [asset] = await db.execute("SELECT * FROM assets WHERE id = ?", [id]);
    if (asset.length === 0)
      return res.status(404).json({ error: "Tài sản không tồn tại" });

    const assetData = asset[0];
    const totalFragments = Math.floor(parseFloat(assetData.total_value) / parseFloat(assetData.fragment_price));
    
    // Calculate available fragments
    const [sold] = await db.execute(
      "SELECT SUM(fragment_count) as total_sold FROM portfolios WHERE asset_id = ?",
      [id]
    );
    const soldCount = parseFloat(sold[0]?.total_sold || 0);
    const availableFragments = totalFragments - soldCount;

    // Lấy lịch sử giá trong 24h qua để vẽ biểu đồ nến/line
    const [history] = await db.execute(
      "SELECT price, created_at FROM price_history WHERE asset_id = ? ORDER BY created_at ASC LIMIT 500",
      [id],
    );

    const priceHistory = history.map((h) => ({
      price: parseFloat(h.price),
      timestamp: h.created_at instanceof Date ? h.created_at.toISOString() : (h.created_at ?? null),
    }));

    const formatted = {
      id: assetData.id.toString(),
      name: assetData.name,
      description: assetData.description || '',
      image_url: assetData.obj_path || assetData.obj_url || '',
      total_value: parseFloat(assetData.total_value),
      fragment_price: parseFloat(engineService.assets[assetData.id]?.price || assetData.fragment_price),
      total_fragments: totalFragments,
      available_fragments: Math.max(0, availableFragments),
      base_yield_percent: parseFloat(assetData.apy),
      current_yield_percent: parseFloat(assetData.apy),
      category: 'digital',
      created_at: assetData.created_at,
      price_history: priceHistory,
    };

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Lỗi truy vấn chi tiết tài sản" });
  }
};

// 2b. Danh sách holders (người đang nắm giữ fragments) theo public key (wallet_address)
exports.getHolders = async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.execute(
      `SELECT u.wallet_address, p.fragment_count
       FROM portfolios p
       JOIN users u ON p.user_id = u.id
       WHERE p.asset_id = ? AND p.fragment_count > 0
       ORDER BY p.fragment_count DESC`,
      [id],
    );
    const holders = rows.map((r) => ({
      wallet_address: r.wallet_address && String(r.wallet_address).match(/^0x[a-fA-F0-9]{40}$/) ? r.wallet_address : "Anonymous",
      fragment_count: parseFloat(r.fragment_count || 0),
    }));
    res.json(holders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not fetch holders" });
  }
};

// 3. Lấy danh mục đầu tư của người dùng hiện tại (Portfolio)
exports.getUserPortfolio = async (req, res) => {
  const userId = req.userId; // Lấy từ authMiddleware
  try {
    const [portfolio] = await db.execute(
      `SELECT p.fragment_count, a.name, a.fragment_price, a.apy, a.obj_path, a.id, a.total_value, a.description
             FROM portfolios p 
             JOIN assets a ON p.asset_id = a.id 
             WHERE p.user_id = ? AND a.status = 'LISTED'`,
      [userId],
    );

    // Tính toán lợi nhuận ước tính (Estimated Earnings)
    const summary = portfolio.map((item) => {
      const currentPrice =
        parseFloat(engineService.assets[item.id]?.price || item.fragment_price);
      const currentValuation = parseFloat(item.fragment_count) * currentPrice;
      return {
        ...item,
        currentPrice,
        currentValuation,
        profitPerSec: (currentValuation * (parseFloat(item.apy) / 100)) / (365 * 24 * 3600),
      };
    });

    res.json(summary);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Lỗi lấy danh mục đầu tư" });
  }
};

// 4. Model preview: serve GLB/GLTF full file, or truncated OBJ for large files
exports.getObjPreview = async (req, res) => {
  const { id } = req.params;
  const maxLines = Math.min(
    parseInt(req.query.maxLines, 10) || DEFAULT_MAX_PREVIEW_LINES,
    ABSOLUTE_MAX_PREVIEW_LINES
  );
  try {
    const [rows] = await db.execute(
      "SELECT obj_path, obj_url FROM assets WHERE id = ?",
      [id]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: "Tài sản không tồn tại" });
    const modelPath = rows[0].obj_path || rows[0].obj_url;
    if (!modelPath)
      return res.status(404).json({ error: "Tài sản không có file 3D" });
    const lower = modelPath.toLowerCase();
    const relativePath = modelPath.startsWith("/") ? modelPath.slice(1) : modelPath;
    const fullPath = path.join(__dirname, "../../public", relativePath);
    if (!fs.existsSync(fullPath))
      return res.status(404).json({ error: "File không tìm thấy trên đĩa" });

    // GLB/GLTF: serve full file (lightweight; no truncation)
    if (lower.endsWith(".glb")) {
      res.setHeader("Content-Type", "model/gltf-binary");
      return res.sendFile(path.resolve(fullPath));
    }
    if (lower.endsWith(".gltf")) {
      res.setHeader("Content-Type", "model/gltf+json");
      return res.sendFile(path.resolve(fullPath));
    }

    // OBJ: stream first N lines for large files
    if (!lower.endsWith(".obj"))
      return res.status(404).json({ error: "Định dạng file không hỗ trợ (chỉ .obj, .glb, .gltf)" });

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    const rl = readline.createInterface({
      input: fs.createReadStream(fullPath),
      crlfDelay: Infinity,
    });
    let count = 0;
    let first = true;
    rl.on("line", (line) => {
      if (count >= maxLines) {
        rl.close();
        return;
      }
      res.write(first ? line : "\n" + line);
      first = false;
      count++;
      if (count >= maxLines) rl.close();
    });
    rl.on("close", () => res.end());
    rl.on("error", (err) => {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: "Lỗi đọc file OBJ" });
      else res.end();
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent)
      res.status(500).json({ error: "Lỗi tạo preview" });
  }
};
