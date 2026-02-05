const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const {
  authMiddleware,
  adminMiddleware,
} = require("../middleware/authMiddleware");
const multer = require("multer");
const path = require("path");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "public/uploads/"),
  filename: (req, file, cb) =>
    cb(null, `asset-${Date.now()}${path.extname(file.originalname)}`),
});
const upload = multer({ storage: storage });

router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * tags:
 * - name: Admin
 *   description: Quyền quản trị hệ thống
 */

/**
 * @swagger
 * /api/admin/assets/add:
 *   post:
 *     summary: Thêm tài sản 3D mới
 *     description: Tạo và niêm yết một tài sản 3D mới lên thị trường
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - total_value
 *               - apy
 *               - objFile
 *             properties:
 *               name:
 *                 type: string
 *                 description: Tên tài sản
 *                 example: "Luxury Villa 3D"
 *               description:
 *                 type: string
 *                 description: Mô tả tài sản
 *               total_value:
 *                 type: number
 *                 description: Tổng giá trị tài sản
 *                 example: 100000
 *               apy:
 *                 type: number
 *                 description: Lãi suất năm (APY)
 *                 example: 12.5
 *               objFile:
 *                 type: string
 *                 format: binary
 *                 description: File 3D model (.glb, .gltf, or .obj)
 *     responses:
 *       201:
 *         description: Đã niêm yết tài sản thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 assetId:
 *                   type: integer
 *       400:
 *         description: Dữ liệu không hợp lệ
 *       401:
 *         description: Chưa xác thực hoặc không phải admin
 *       500:
 *         description: Lỗi hệ thống
 */

router.post(
  "/assets/add",
  upload.single("objFile"),
  adminController.addNewAsset,
);

/**
 * @swagger
 * /api/admin/assets/all:
 *   delete:
 *     summary: Xóa tất cả tài sản
 *     description: Xóa toàn bộ bảng assets (CASCADE xóa portfolios, price_history, v.v.)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Đã xóa thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 deletedCount: { type: integer }
 *       401:
 *         description: Chưa xác thực hoặc không phải admin
 *       500:
 *         description: Lỗi hệ thống
 */
router.delete("/assets/all", adminController.deleteAllAssets);

/**
 * @swagger
 * /api/admin/projects/all:
 *   delete:
 *     summary: Xóa toàn bộ dự án (database + uploads)
 *     description: Xóa toàn bộ dữ liệu database và thư mục public/uploads
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Đã xóa thành công
 *       401:
 *         description: Chưa xác thực hoặc không phải admin
 *       500:
 *         description: Lỗi hệ thống
 */
router.delete("/projects/all", adminController.deleteAllProjects);

/**
 * @swagger
 * /api/admin/bots/set-target:
 *   post:
 *     summary: Cấu hình Ghost Protocol Bot
 *     description: Thiết lập mục tiêu giá cho bot giao dịch tự động
 *     tags: [Admin]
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
 *               - targetPrice
 *               - durationMinutes
 *             properties:
 *               assetId:
 *                 type: integer
 *                 description: ID của tài sản
 *                 example: 1
 *               targetPrice:
 *                 type: number
 *                 description: Giá mục tiêu
 *                 example: 10.5
 *               durationMinutes:
 *                 type: integer
 *                 description: Thời gian hoạt động (phút)
 *                 example: 60
 *     responses:
 *       200:
 *         description: Đã kích hoạt Bot thành công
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
 *         description: Chưa xác thực hoặc không phải admin
 *       404:
 *         description: Không tìm thấy tài sản
 *       500:
 *         description: Lỗi hệ thống
 */

router.post("/bots/set-target", adminController.setBotTarget);
router.post("/bots/set-price-matrix", adminController.setPriceMatrix);
router.post("/bots/stop", adminController.stopBot);

/**
 * @swagger
 * /api/admin/financial/report:
 *   get:
 *     summary: Xem báo cáo tài chính tổng quan
 *     description: Trả về các chỉ số tài chính của toàn hệ thống
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Báo cáo tài chính
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalUsers:
 *                   type: integer
 *                 totalVault:
 *                   type: number
 *                 totalPaidOut:
 *                   type: number
 *                 totalTransactions:
 *                   type: integer
 *                 totalFees:
 *                   type: number
 *       401:
 *         description: Chưa xác thực hoặc không phải admin
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/financial/report", adminController.getFinancialOverview);

router.get("/users", adminController.listUsers);
router.post("/users/add-budget", adminController.addBudget);
router.get("/transactions", adminController.listTransactions);

router.get("/stats/user-growth", adminController.getStatsUserGrowth);
router.get("/stats/financial-growth", adminController.getStatsFinancialGrowth);
router.get("/stats/database", adminController.getStatsDatabaseStatus);

router.get("/database/tables", adminController.getDatabaseTables);
router.get("/database/tables/:tableName", adminController.getTableData);
router.put("/database/tables/:tableName/rows", adminController.updateTableRow);
router.delete("/database/tables/:tableName/rows/:id", adminController.deleteTableRow);
router.post("/database/tables/:tableName/rows/copy", adminController.copyTableRow);
router.post("/database/query", adminController.runDatabaseQuery);

router.get("/bots/status", adminController.getBotsStatus);
router.get("/bots/activity-log", adminController.getBotsActivityLog);

/**
 * @swagger
 * /api/admin/users/manage:
 *   post:
 *     summary: Quản lý trạng thái người dùng
 *     description: Kích hoạt hoặc cấm người dùng
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - action
 *             properties:
 *               userId:
 *                 type: integer
 *                 description: ID của người dùng
 *                 example: 1
 *               action:
 *                 type: string
 *                 enum: [ACTIVE, BANNED]
 *                 description: Hành động thực hiện
 *                 example: "ACTIVE"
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
 *         description: Chưa xác thực hoặc không phải admin
 *       404:
 *         description: Không tìm thấy người dùng
 *       500:
 *         description: Lỗi hệ thống
 */
router.post("/users/manage", adminController.manageUserStatus);

router.post("/ai/query", adminController.aiQuery);

module.exports = router;
