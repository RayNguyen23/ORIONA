const express = require("express");
const router = express.Router();
const ghostEventController = require("../controllers/ghostEventController");

/**
 * @swagger
 * tags:
 * - name: Ghost Events
 *   description: Quản lý Ghost Protocol events
 */

/**
 * @swagger
 * /api/ghost-events/active:
 *   get:
 *     summary: Lấy ghost event đang hoạt động
 *     description: Trả về thông tin về ghost event đang diễn ra (nếu có)
 *     tags: [Ghost Events]
 *     responses:
 *       200:
 *         description: Thông tin ghost event
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     name:
 *                       type: string
 *                     type:
 *                       type: string
 *                       enum: [positive, negative]
 *                     description:
 *                       type: string
 *                     effect:
 *                       type: string
 *                     yield_modifier:
 *                       type: number
 *                       description: "Hệ số điều chỉnh yield (ví dụ: 0.2 = +20%)"
 *                     trading_tax_modifier:
 *                       type: number
 *                       description: Hệ số điều chỉnh phí giao dịch
 *                     duration_minutes:
 *                       type: integer
 *                     is_active:
 *                       type: boolean
 *                     started_at:
 *                       type: string
 *                       format: date-time
 *                     ends_at:
 *                       type: string
 *                       format: date-time
 *                     created_at:
 *                       type: string
 *                 - type: "null"
 *                   description: Không có ghost event nào đang hoạt động
 *       500:
 *         description: Lỗi hệ thống
 */
router.get("/active", ghostEventController.getActiveGhostEvent);

module.exports = router;
