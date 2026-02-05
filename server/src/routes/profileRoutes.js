const express = require("express");
const router = express.Router();
const profileController = require("../controllers/profileController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Profile
 *   description: Quản lý hồ sơ người dùng
 */

/**
 * @swagger
 * /api/profile:
 *   get:
 *     summary: Lấy thông tin hồ sơ người dùng
 *     description: Trả về thông tin chi tiết về hồ sơ, số dư, XP, level và thống kê
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thông tin hồ sơ
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                 email:
 *                   type: string
 *                 wallet_balance:
 *                   type: number
 *                 total_yield_rate:
 *                   type: number
 *                 xp:
 *                   type: integer
 *                 level:
 *                   type: integer
 *                 rank_percentile:
 *                   type: number
 *                 todays_earnings:
 *                   type: number
 *                 yesterdays_earnings:
 *                   type: number
 *                 earnings_sparkline:
 *                   type: array
 *                   items:
 *                     type: number
 *                 created_at:
 *                   type: string
 *                 updated_at:
 *                   type: string
 *       401:
 *         description: Chưa xác thực
 *       404:
 *         description: Không tìm thấy người dùng
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/", authMiddleware, profileController.getProfile);

/**
 * @swagger
 * /api/profile:
 *   put:
 *     summary: Cập nhật thông tin hồ sơ
 *     description: Cập nhật các thông tin trong hồ sơ người dùng
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               balance:
 *                 type: number
 *                 description: Số dư ví (chỉ admin)
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       400:
 *         description: Dữ liệu không hợp lệ
 *       401:
 *         description: Chưa xác thực
 *       500:
 *         description: Lỗi hệ thống
 */
router.put("/", authMiddleware, profileController.updateProfile);

module.exports = router;
