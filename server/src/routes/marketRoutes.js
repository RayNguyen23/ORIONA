const express = require("express");
const router = express.Router();
const marketController = require("../controllers/marketController");

/**
 * @swagger
 * tags:
 * - name: Market
 *   description: Thông tin thị trường và thống kê
 */

/**
 * @swagger
 * /api/market/stats:
 *   get:
 *     summary: Lấy thống kê thị trường
 *     description: Trả về các chỉ số tổng quan của thị trường (TVL, volume, fees, etc.)
 *     tags: [Market]
 *     responses:
 *       200:
 *         description: Thống kê thị trường
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 total_tvl:
 *                   type: number
 *                   description: Tổng giá trị bị khóa
 *                 volume_24h:
 *                   type: number
 *                   description: Khối lượng giao dịch 24h
 *                 fees_24h:
 *                   type: number
 *                   description: Tổng phí thu được trong 24h
 *                 trades_last_hour:
 *                   type: integer
 *                   description: Số lượng giao dịch trong giờ qua
 *                 active_users:
 *                   type: integer
 *                   description: Số người dùng hoạt động trong 24h
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/stats", marketController.getMarketStats);

/**
 * @swagger
 * /api/market/trending:
 *   get:
 *     summary: Lấy danh sách tài sản đang trending
 *     description: Trả về top 5 tài sản có yield cao nhất
 *     tags: [Market]
 *     responses:
 *       200:
 *         description: Danh sách tài sản trending
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: string
 *                   name:
 *                     type: string
 *                   description:
 *                     type: string
 *                   image_url:
 *                     type: string
 *                   total_value:
 *                     type: number
 *                   fragment_price:
 *                     type: number
 *                   total_fragments:
 *                     type: integer
 *                   available_fragments:
 *                     type: integer
 *                   base_yield_percent:
 *                     type: number
 *                   current_yield_percent:
 *                     type: number
 *                   category:
 *                     type: string
 *                   created_at:
 *                     type: string
 *                   priceChange24h:
 *                     type: number
 *                   tradeVolume24h:
 *                     type: number
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/trending", marketController.getTrendingAssets);

/**
 * @swagger
 * /api/market/whale-activity:
 *   get:
 *     summary: Lấy hoạt động của các whale
 *     description: Trả về các giao dịch lớn (>= $1000) trong hệ thống
 *     tags: [Market]
 *     responses:
 *       200:
 *         description: Danh sách hoạt động whale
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
 *                   action:
 *                     type: string
 *                     enum: [buy, sell]
 *                   fragments:
 *                     type: integer
 *                   total_value:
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
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/whale-activity", marketController.getWhaleActivity);

module.exports = router;
