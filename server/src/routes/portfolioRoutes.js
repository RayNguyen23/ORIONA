const express = require("express");
const router = express.Router();
const portfolioController = require("../controllers/portfolioController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Portfolio
 *   description: Quản lý danh mục đầu tư và fragments
 */

/**
 * @swagger
 * /api/portfolio/fragments:
 *   get:
 *     summary: Lấy danh sách fragments của người dùng
 *     description: Trả về tất cả các fragments mà người dùng đang sở hữu, kèm thông tin tài sản
 *     tags: [Portfolio]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách fragments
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
 *                   fragments_owned:
 *                     type: number
 *                   purchase_price_avg:
 *                     type: number
 *                   created_at:
 *                     type: string
 *                   updated_at:
 *                     type: string
 *                   asset:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       description:
 *                         type: string
 *                       image_url:
 *                         type: string
 *                       total_value:
 *                         type: number
 *                       fragment_price:
 *                         type: number
 *                       total_fragments:
 *                         type: integer
 *                       available_fragments:
 *                         type: integer
 *                       base_yield_percent:
 *                         type: number
 *                       current_yield_percent:
 *                         type: number
 *                       category:
 *                         type: string
 *                       created_at:
 *                         type: string
 *       401:
 *         description: Chưa xác thực
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/fragments", authMiddleware, portfolioController.getUserFragments);
router.put("/drip", authMiddleware, portfolioController.setDrip);

module.exports = router;
