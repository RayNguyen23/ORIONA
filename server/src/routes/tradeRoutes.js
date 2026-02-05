const express = require("express");
const router = express.Router();
const tradeController = require("../controllers/tradeController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Trade
 *   description: Giao dịch mua/bán fragments
 */

/**
 * @swagger
 * /api/trade/buy:
 *   post:
 *     summary: Mua fragments của một tài sản
 *     description: Thực hiện giao dịch mua fragments, tự động tính phí 2.5%
 *     tags: [Trade]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - assetId
 *               - quantity
 *             properties:
 *               assetId:
 *                 type: string
 *                 description: ID của tài sản
 *                 example: "1"
 *               quantity:
 *                 type: integer
 *                 description: Số lượng fragments muốn mua
 *                 minimum: 1
 *                 example: 10
 *     responses:
 *       200:
 *         description: Mua thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 transaction:
 *                   type: object
 *                   properties:
 *                     assetId:
 *                       type: string
 *                     quantity:
 *                       type: integer
 *                     totalPrice:
 *                       type: number
 *                     fee:
 *                       type: number
 *                     totalCost:
 *                       type: number
 *       400:
 *         description: Dữ liệu không hợp lệ hoặc không đủ fragments/số dư
 *       401:
 *         description: Chưa xác thực
 *       404:
 *         description: Không tìm thấy tài sản
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/buy", authMiddleware, tradeController.buyFragments);

/**
 * @swagger
 * /api/trade/sell:
 *   post:
 *     summary: Bán fragments của một tài sản
 *     description: Thực hiện giao dịch bán fragments, tự động tính phí 2.5%
 *     tags: [Trade]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - assetId
 *               - quantity
 *             properties:
 *               assetId:
 *                 type: string
 *                 description: ID của tài sản
 *                 example: "1"
 *               quantity:
 *                 type: integer
 *                 description: Số lượng fragments muốn bán
 *                 minimum: 1
 *                 example: 5
 *     responses:
 *       200:
 *         description: Bán thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 transaction:
 *                   type: object
 *                   properties:
 *                     assetId:
 *                       type: string
 *                     quantity:
 *                       type: integer
 *                     totalPrice:
 *                       type: number
 *                     fee:
 *                       type: number
 *                     netProceeds:
 *                       type: number
 *       400:
 *         description: Dữ liệu không hợp lệ hoặc không đủ fragments
 *       401:
 *         description: Chưa xác thực
 *       404:
 *         description: Không tìm thấy tài sản
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/sell", authMiddleware, tradeController.sellFragments);

module.exports = router;
