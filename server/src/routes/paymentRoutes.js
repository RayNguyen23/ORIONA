const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/paymentController");

/**
 * @swagger
 * tags:
 *   - name: Payment
 *     description: Client payment verification (Sepay)
 */

/**
 * @swagger
 * /api/payment/verify:
 *   post:
 *     summary: Verify payment via Sepay
 *     description: Checks Sepay for ORIONA-DEPOSIT-{UUID} and verifies exact amount
 *     tags: [Payment]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - amount
 *               - uuid
 *             properties:
 *               amount:
 *                 type: number
 *                 description: Amount transferred in VND (min 1000)
 *               uuid:
 *                 type: string
 *                 description: User UUID from payment URL (identifies account to credit)
 *     responses:
 *       200:
 *         description: Payment verified
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 payment:
 *                   type: object
 *                   properties:
 *                     amount: { type: number }
 *                     bank_ref: { type: string }
 *                     paid_at: { type: string }
 *       400:
 *         description: Missing transaction note
 *       404:
 *         description: Payment not found yet
 *       500:
 *         description: Server error
 */
router.post("/verify", paymentController.verifyPayment);
router.get("/balance/:uuid", paymentController.getBalanceByUuid);
router.get("/user/:uuid", paymentController.getPaymentUserByUuid);
router.post("/withdraw", paymentController.withdraw);

module.exports = router;
