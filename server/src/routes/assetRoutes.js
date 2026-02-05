const express = require("express");
const router = express.Router();
const assetController = require("../controllers/assetController");
const { authMiddleware } = require("../middleware/authMiddleware");

/**
 * @swagger
 * tags:
 * - name: Assets
 *   description: Truy vấn tài sản
 */

/**
 * @swagger
 * /api/assets/all:
 *   get:
 *     summary: Lấy danh sách tất cả tài sản đang niêm yết
 *     description: Trả về danh sách tất cả các tài sản 3D đang được niêm yết trên thị trường
 *     tags: [Assets]
 *     responses:
 *       200:
 *         description: Danh sách tài sản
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
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/all", assetController.getAllAssets);

/**
 * @swagger
 * /api/assets/details/{id}:
 *   get:
 *     summary: Lấy thông tin chi tiết của một tài sản
 *     description: Trả về thông tin chi tiết và lịch sử giá của tài sản
 *     tags: [Assets]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID của tài sản
 *         example: "1"
 *     responses:
 *       200:
 *         description: Thông tin chi tiết tài sản
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                 name:
 *                   type: string
 *                 description:
 *                   type: string
 *                 image_url:
 *                   type: string
 *                 total_value:
 *                   type: number
 *                 fragment_price:
 *                   type: number
 *                 total_fragments:
 *                   type: integer
 *                 available_fragments:
 *                   type: integer
 *                 base_yield_percent:
 *                   type: number
 *                 current_yield_percent:
 *                   type: number
 *                 category:
 *                   type: string
 *                 created_at:
 *                   type: string
 *       404:
 *         description: Không tìm thấy tài sản
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/details/:id", assetController.getAssetDetails);

/**
 * @swagger
 * /api/assets/holders/{id}:
 *   get:
 *     summary: Lấy danh sách holders (public key + số fragments) của tài sản
 *     tags: [Assets]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: [{ wallet_address, fragment_count }]
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/holders/:id", assetController.getHolders);

/**
 * @swagger
 * /api/assets/preview/{id}:
 *   get:
 *     summary: Lấy preview OBJ (truncated) cho 3D viewer
 *     description: Trả về N dòng đầu của file .obj để tránh tải file quá lớn (vd. 1.6M dòng) trên mobile. Query maxLines (mặc định 150000).
 *     tags: [Assets]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: maxLines
 *         schema: { type: integer }
 *     responses:
 *       200: { description: Nội dung OBJ (text/plain) }
 *       404: { description: Không tìm thấy tài sản hoặc file OBJ }
 *       500: { description: Lỗi hệ thống }
 */
router.get("/preview/:id", assetController.getObjPreview);

/**
 * @swagger
 * /api/assets/my-portfolio:
 *   get:
 *     summary: Lấy danh mục đầu tư của người dùng
 *     description: Trả về danh sách các tài sản mà người dùng đang sở hữu
 *     tags: [Assets]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh mục đầu tư
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   fragment_count:
 *                     type: number
 *                   name:
 *                     type: string
 *                   fragment_price:
 *                     type: number
 *                   apy:
 *                     type: number
 *                   currentPrice:
 *                     type: number
 *                   currentValuation:
 *                     type: number
 *                   profitPerSec:
 *                     type: number
 *       401:
 *         description: Chưa xác thực
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/my-portfolio", authMiddleware, assetController.getUserPortfolio);

module.exports = router;
