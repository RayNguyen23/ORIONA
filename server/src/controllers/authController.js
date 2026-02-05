const crypto = require("crypto");
const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const speakeasy = require("speakeasy");
const { v4: uuidv4 } = require("uuid");

const TOTP_OPTIONS = { encoding: "base32", digits: 6, step: 30 };

/**
 * ORIONA AUTH CONTROLLER (highest security)
 * JWT secret required in production; bcrypt rounds configurable; admin tokens shorter expiry.
 */

const BCRYPT_ROUNDS = Math.min(14, Math.max(10, parseInt(process.env.BCRYPT_ROUNDS, 10) || 12));
const DEFAULT_SECRET = "ORIONA_SECRET";
const isProduction = process.env.NODE_ENV === "production";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (isProduction && (!secret || secret.trim() === "" || secret === DEFAULT_SECRET))
    return null;
  return secret || DEFAULT_SECRET;
}

function getJwtExpiry(role) {
  if (role === "ADMIN") return process.env.JWT_ADMIN_EXPIRY || "4h";
  return process.env.JWT_EXPIRY || "24h";
}

// 1. Đăng ký tài khoản mới
exports.register = async (req, res) => {
  const { email, password } = req.body;

  try {
    const secret = getJwtSecret();
    if (!secret) return res.status(503).json({ error: "Server configuration error." });

    const [existing] = await db.execute(
      "SELECT id FROM users WHERE email = ?",
      [email],
    );
    if (existing.length > 0)
      return res.status(400).json({ error: "Email đã được sử dụng" });

    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let uuid = uuidv4();
    const recoveryKey = crypto.randomBytes(32).toString("hex");
    const recoveryKeyLookup = recoveryKey.slice(0, 16);
    const recoveryKeyHash = await bcrypt.hash(recoveryKey, BCRYPT_ROUNDS);

    // New users: balance/earnings 0, uuid for payment URL, key_status true; optional recovery_key for login
    let result;
    let includeRecoveryKey = false;
    try {
      const [r] = await db.execute(
        "INSERT INTO users (email, password, balance, earnings, uuid, key_status, recovery_key_lookup, recovery_key_hash) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
        [email, hashedPassword, 0, 0, uuid, recoveryKeyLookup, recoveryKeyHash],
      );
      result = r;
      includeRecoveryKey = true;
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        try {
          const [r] = await db.execute(
            "INSERT INTO users (email, password, balance, earnings, uuid, key_status) VALUES (?, ?, ?, ?, ?, 1)",
            [email, hashedPassword, 0, 0, uuid],
          );
          result = r;
        } catch (e2) {
          if (e2 && e2.code === "ER_BAD_FIELD_ERROR") {
            uuid = undefined;
            const [r] = await db.execute(
              "INSERT INTO users (email, password, balance, earnings) VALUES (?, ?, ?, ?)",
              [email, hashedPassword, 0, 0],
            );
            result = r;
          } else throw e2;
        }
      } else {
        throw e;
      }
    }

    const token = jwt.sign(
      { id: result.insertId, role: "USER" },
      secret,
      { expiresIn: getJwtExpiry("USER") },
    );

    const data = {
      token,
      user: {
        id: result.insertId.toString(),
        uuid,
        email: email,
        balance: 0,
        role: "user",
        key_status: true,
        created_at: new Date().toISOString(),
      },
    };
    if (includeRecoveryKey) data.recoveryKey = recoveryKey;

    res.status(201).json({
      success: true,
      message: "Đăng ký thành công",
      data,
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi hệ thống khi đăng ký" });
  }
};

// 1b. Đăng nhập bằng recovery key (key shown once at signup)
exports.loginWithRecoveryKey = async (req, res) => {
  const { recoveryKey } = req.body;
  const key = typeof recoveryKey === "string" ? recoveryKey.trim() : "";
  if (!key || key.length < 16)
    return res.status(400).json({ error: "Invalid recovery key" });

  try {
    const lookup = key.slice(0, 16);
    let users;
    try {
      const [rows] = await db.execute(
        "SELECT id, email, balance, role, uuid, created_at, recovery_key_hash FROM users WHERE recovery_key_lookup = ?",
        [lookup],
      );
      users = rows;
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR")
        return res.status(400).json({ error: "Recovery key login not available" });
      throw e;
    }
    if (users.length === 0)
      return res.status(401).json({ error: "Invalid recovery key" });

    const user = users[0];
    const match = await bcrypt.compare(key, user.recovery_key_hash);
    if (!match)
      return res.status(401).json({ error: "Invalid recovery key" });

    const secret = getJwtSecret();
    if (!secret) return res.status(503).json({ error: "Server configuration error." });

    const role = (user.role || "USER").toUpperCase();
    const token = jwt.sign(
      { id: user.id, role },
      secret,
      { expiresIn: getJwtExpiry(role) },
    );

    res.json({
      success: true,
      token,
      data: {
        token,
        user: {
          id: user.id.toString(),
          uuid: user.uuid,
          email: user.email,
          balance: parseFloat(user.balance || 0),
          role: user.role,
          created_at: user.created_at,
        },
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
};

// 2. Đăng nhập & Cấp Token
exports.login = async (req, res) => {
  const { email, password } = req.body;

  try {
    let users;
    try {
      const [rows] = await db.execute(
        "SELECT id, email, password, balance, role, uuid, key_status, two_factor_enabled, created_at FROM users WHERE email = ?",
        [email],
      );
      users = rows;
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        const [rows] = await db.execute(
          "SELECT id, email, password, balance, role, uuid, key_status, created_at FROM users WHERE email = ?",
          [email],
        );
        users = rows;
        if (users[0]) users[0].two_factor_enabled = 0;
      } else {
        throw e;
      }
    }
    if (users.length === 0)
      return res.status(401).json({ error: "Sai email hoặc mật khẩu" });

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(401).json({ error: "Sai email hoặc mật khẩu" });

    if (typeof user.key_status !== "undefined" && user.key_status !== 1 && user.key_status !== true) {
      return res
        .status(401)
        .json({ error: "Key invalid or revoked. Please log in again." });
    }

    const twoFactorEnabled = !!(user.two_factor_enabled != null && user.two_factor_enabled !== 0);
    if (twoFactorEnabled) {
      const secret = getJwtSecret();
      if (!secret) return res.status(503).json({ error: "Server configuration error." });
      const challengeToken = jwt.sign(
        { id: user.id, purpose: "2fa" },
        secret,
        { expiresIn: "5m" },
      );
      return res.json({
        success: true,
        needs2FA: true,
        challengeToken,
        message: "Enter the code from your authenticator app",
      });
    }

    const secret = getJwtSecret();
    if (!secret) return res.status(503).json({ error: "Server configuration error." });

    const role = (user.role || "USER").toUpperCase();
    const token = jwt.sign(
      { id: user.id, role },
      secret,
      { expiresIn: getJwtExpiry(role) },
    );

    res.json({
      success: true,
      token,
      data: {
        token,
        user: {
          id: user.id.toString(),
          uuid: user.uuid,
          email: user.email,
          balance: parseFloat(user.balance || 0),
          role: user.role,
          key_status: typeof user.key_status === "undefined" ? true : !!user.key_status,
          created_at: user.created_at,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi đăng nhập" });
  }
};

// 2FA: verify code after login (no Bearer; use challengeToken from login response)
exports.verify2FALogin = async (req, res) => {
  const { challengeToken, code } = req.body;
  if (!challengeToken || !code) {
    return res.status(400).json({ error: "challengeToken and code required" });
  }
  try {
    const secret = getJwtSecret();
    if (!secret) return res.status(503).json({ error: "Server configuration error." });
    const payload = jwt.verify(challengeToken, secret);
    if (payload.purpose !== "2fa" || !payload.id) {
      return res.status(401).json({ error: "Invalid challenge" });
    }
    const userId = payload.id;
    let rows;
    try {
      [rows] = await db.execute(
        "SELECT id, email, balance, role, uuid, key_status, two_factor_secret, two_factor_enabled FROM users WHERE id = ?",
        [userId],
      );
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        return res.status(401).json({ error: "2FA not configured" });
      }
      throw e;
    }
    if (!rows.length) return res.status(401).json({ error: "Invalid challenge" });
    const user = rows[0];
    if (!user.two_factor_secret || !user.two_factor_enabled) {
      return res.status(401).json({ error: "2FA not enabled" });
    }
    const valid = speakeasy.totp.verify({
      secret: user.two_factor_secret,
      encoding: TOTP_OPTIONS.encoding,
      token: String(code).replace(/\s/g, ""),
      window: 1,
    });
    if (!valid) {
      return res.status(401).json({ error: "Invalid or expired code" });
    }
    const role = (user.role || "USER").toUpperCase();
    const token = jwt.sign(
      { id: user.id, role },
      secret,
      { expiresIn: getJwtExpiry(role) },
    );
    res.json({
      success: true,
      token,
      data: {
        token,
        user: {
          id: user.id.toString(),
          uuid: user.uuid,
          email: user.email,
          balance: parseFloat(user.balance || 0),
          role: user.role,
          key_status: typeof user.key_status === "undefined" ? true : !!user.key_status,
          created_at: user.created_at,
        },
      },
    });
  } catch (err) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Invalid or expired challenge" });
    }
    res.status(500).json({ error: "Lỗi xác thực 2FA" });
  }
};

// 2FA: get status (auth)
exports.get2FAStatus = async (req, res) => {
  const userId = req.userId;
  try {
    let rows;
    try {
      [rows] = await db.execute(
        "SELECT two_factor_enabled FROM users WHERE id = ?",
        [userId],
      );
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        return res.json({ two_factor_enabled: false });
      }
      throw e;
    }
    const enabled = !!(rows[0] && rows[0].two_factor_enabled);
    res.json({ two_factor_enabled: enabled });
  } catch (err) {
    res.status(500).json({ error: "Error fetching 2FA status" });
  }
};

// 2FA: setup — generate secret, save to user (not enabled until verify)
exports.setup2FA = async (req, res) => {
  const userId = req.userId;
  try {
    const [[userRow]] = await db.execute("SELECT email FROM users WHERE id = ?", [userId]);
    const label = userRow?.email ? `Oriona (${userRow.email})` : "Oriona";
    const secret = speakeasy.generateSecret({
      name: label,
      length: 20,
    });
    try {
      await db.execute(
        "UPDATE users SET two_factor_secret = ?, two_factor_enabled = 0 WHERE id = ?",
        [secret.base32, userId],
      );
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        return res.status(501).json({ error: "2FA not available on server" });
      }
      throw e;
    }
    res.json({
      secret: secret.base32,
      otpauth_url: secret.otpauth_url,
    });
  } catch (err) {
    res.status(500).json({ error: "Error setting up 2FA" });
  }
};

// 2FA: verify code and enable (auth)
exports.verify2FA = async (req, res) => {
  const userId = req.userId;
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: "code required" });
  try {
    const [rows] = await db.execute(
      "SELECT two_factor_secret FROM users WHERE id = ?",
      [userId],
    );
    if (!rows.length || !rows[0].two_factor_secret) {
      return res.status(400).json({ error: "Run setup first" });
    }
    const valid = speakeasy.totp.verify({
      secret: rows[0].two_factor_secret,
      encoding: TOTP_OPTIONS.encoding,
      token: String(code).replace(/\s/g, ""),
      window: 1,
    });
    if (!valid) {
      return res.status(401).json({ error: "Invalid or expired code" });
    }
    await db.execute(
      "UPDATE users SET two_factor_enabled = 1 WHERE id = ?",
      [userId],
    );
    res.json({ success: true, two_factor_enabled: true });
  } catch (err) {
    res.status(500).json({ error: "Error enabling 2FA" });
  }
};

// 2FA: disable (auth) — body: password, code
exports.disable2FA = async (req, res) => {
  const userId = req.userId;
  const { password, code } = req.body;
  if (!password || !code) {
    return res.status(400).json({ error: "password and code required" });
  }
  try {
    const [rows] = await db.execute(
      "SELECT password, two_factor_secret, two_factor_enabled FROM users WHERE id = ?",
      [userId],
    );
    if (!rows.length) return res.status(401).json({ error: "Unauthorized" });
    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: "Wrong password" });
    if (!user.two_factor_secret) {
      return res.json({ success: true, two_factor_enabled: false });
    }
    const valid = speakeasy.totp.verify({
      secret: user.two_factor_secret,
      encoding: TOTP_OPTIONS.encoding,
      token: String(code).replace(/\s/g, ""),
      window: 1,
    });
    if (!valid) {
      return res.status(401).json({ error: "Invalid or expired code" });
    }
    try {
      await db.execute(
        "UPDATE users SET two_factor_secret = NULL, two_factor_enabled = 0 WHERE id = ?",
        [userId],
      );
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        return res.status(501).json({ error: "2FA not available" });
      }
      throw e;
    }
    res.json({ success: true, two_factor_enabled: false });
  } catch (err) {
    res.status(500).json({ error: "Error disabling 2FA" });
  }
};

// 3. Reset Account (Chức năng quan trọng cho Invest-Betting)
// Xóa hết tài sản đã mua và trả lại số dư ban đầu
exports.resetAccount = async (req, res) => {
  const userId = req.userId; // Lấy từ middleware xác thực

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Xóa danh mục đầu tư
    await connection.execute("DELETE FROM portfolios WHERE user_id = ?", [
      userId,
    ]);

    // 2. Reset tiền về mức khởi điểm (Ví dụ: $5,000)
    await connection.execute(
      "UPDATE users SET balance = 5000.00, earnings = 0.00 WHERE id = ?",
      [userId],
    );

    // 3. Lưu log hành động reset
    await connection.execute(
      "INSERT INTO transactions (user_id, type, amount, status) VALUES (?, 'RESET', 5000, 'COMPLETED')",
      [userId],
    );

    await connection.commit();
    res.json({ success: true, message: "Tài khoản đã được làm mới!" });
  } catch (err) {
    await connection.rollback();
    res.status(500).json({ error: "Không thể reset tài khoản" });
  } finally {
    connection.release();
  }
};
