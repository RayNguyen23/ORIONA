const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Auth
 *   description: Quản lý xác thực
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Đăng ký tài khoản mới
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 6
 *                 example: password123
 *     responses:
 *       201:
 *         description: Đăng ký thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                     user:
 *                       type: object
 *       400:
 *         description: Email đã được sử dụng
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/register", authController.register);

/**
 * @swagger
 * /api/auth/login-with-recovery-key:
 *   post:
 *     summary: Đăng nhập bằng recovery key (key đã lưu khi đăng ký)
 *     tags: [Auth]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               recoveryKey: { type: string }
 *     responses:
 *       200: { description: Đăng nhập thành công, trả về token + user }
 *       401: { description: Invalid recovery key }
 *       500: { description: Lỗi hệ thống }
 */
router.post("/login-with-recovery-key", authController.loginWithRecoveryKey);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Đăng nhập vào hệ thống
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: password123
 *     responses:
 *       200:
 *         description: Đăng nhập thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     token:
 *                       type: string
 *                     user:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         email:
 *                           type: string
 *                         balance:
 *                           type: number
 *                         role:
 *                           type: string
 *       401:
 *         description: Sai email hoặc mật khẩu
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/login", authController.login);

router.post("/2fa/verify-login", authController.verify2FALogin);
router.get("/2fa/status", authMiddleware, authController.get2FAStatus);
router.post("/2fa/setup", authMiddleware, authController.setup2FA);
router.post("/2fa/verify", authMiddleware, authController.verify2FA);
router.post("/2fa/disable", authMiddleware, authController.disable2FA);

/**
 * @swagger
 * /api/auth/reset-experience:
 *   post:
 *     summary: Reset tài khoản về trạng thái ban đầu
 *     description: Xóa tất cả tài sản đã mua và reset số dư về mức khởi điểm
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Reset thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       401:
 *         description: Chưa xác thực
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/reset-experience", authMiddleware, authController.resetAccount);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Lấy thông tin người dùng hiện tại
 *     description: Trả về thông tin của người dùng đang đăng nhập
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thông tin người dùng
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 authenticated:
 *                   type: boolean
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     email:
 *                       type: string
 *                     balance:
 *                       type: number
 *                     role:
 *                       type: string
 *                     created_at:
 *                       type: string
 *                       format: date-time
 *       401:
 *         description: Chưa xác thực
 *       404:
 *         description: Không tìm thấy người dùng
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const db = require("../config/db");
    let users;
    try {
      const [rows] = await db.execute(
        "SELECT id, email, balance, role, uuid, key_status, created_at FROM users WHERE id = ?",
        [req.userId]
      );
      users = rows;
    } catch (e) {
      if (e && e.code === "ER_BAD_FIELD_ERROR") {
        const [rows] = await db.execute(
          "SELECT id, email, balance, role, created_at FROM users WHERE id = ?",
          [req.userId]
        );
        users = rows;
      } else {
        throw e;
      }
    }

    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = users[0];
    // Only enforce key_status if the column exists in this DB schema.
    if (typeof user.key_status !== "undefined" && user.key_status !== 1 && user.key_status !== true) {
      return res.status(401).json({ error: "Key invalid or revoked. Please log in again." });
    }

    res.json({
      authenticated: true,
      user: {
        id: user.id.toString(),
        uuid: user.uuid,
        email: user.email,
        balance: parseFloat(user.balance || 0),
        role: user.role,
        key_status: typeof user.key_status === "undefined" ? true : !!user.key_status,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching user" });
  }
});

module.exports = router;
