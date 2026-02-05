const express = require("express");
const router = express.Router();
const transactionController = require("../controllers/transactionController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Transactions
 *   description: Lịch sử giao dịch
 */

/**
 * @swagger
 * /api/transactions:
 *   get:
 *     summary: Lấy lịch sử giao dịch
 *     description: Trả về danh sách tất cả các giao dịch của người dùng
 *     tags: [Transactions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 100
 *         description: Số lượng giao dịch tối đa
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Số lượng giao dịch bỏ qua
 *     responses:
 *       200:
 *         description: Danh sách giao dịch
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: string
 *                   user_id:
 *                     type: string
 *                   asset_id:
 *                     type: string
 *                     nullable: true
 *                   type:
 *                     type: string
 *                     enum: [buy, sell, dividend, deposit, reset]
 *                   fragments:
 *                     type: integer
 *                   price_per_fragment:
 *                     type: number
 *                   total_amount:
 *                     type: number
 *                   fee:
 *                     type: number
 *                   created_at:
 *                     type: string
 *                   asset:
 *                     type: object
 *                     nullable: true
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       image_url:
 *                         type: string
 *       401:
 *         description: Chưa xác thực
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/", authMiddleware, transactionController.getTransactions);

module.exports = router;
