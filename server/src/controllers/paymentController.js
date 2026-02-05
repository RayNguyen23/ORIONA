const axios = require("axios");
const db = require("../config/db");
const { getIO } = require("../config/socket");

const SEPAY_API_URL = (process.env.SEPAY_API_URL || "https://my.sepay.vn/userapi/transactions/list").trim();
const VND_TO_USD_RATE = parseFloat(process.env.VND_TO_USD_RATE || "25000", 10) || 25000;

/**
 * Normalize a string for matching: uppercase, remove hyphens/spaces/dots.
 */
function normalizeForMatch(s) {
  return String(s || "")
    .toUpperCase()
    .replace(/-/g, "")
    .replace(/\s/g, "")
    .replace(/\./g, "");
}

/**
 * Get transfer content/description from a transaction (Sepay API may use different field names).
 */
function getTxContent(tx) {
  const raw =
    tx.transaction_content ??
    tx.content ??
    tx.description ??
    tx.note ??
    tx.transfer_content ??
    tx.order_description ??
    tx.transContent ??
    tx.transaction_content_original ??
    "";
  return normalizeForMatch(raw);
}

/**
 * Get incoming amount from a transaction (VND). Sepay may use amount (in) or transferAmount.
 */
function getTxAmountIn(tx) {
  const v =
    tx.amount_in ??
    tx.amount_incoming ??
    tx.transferAmount ??
    tx.amount ??
    tx.transaction_amount ??
    tx.transaction_amount_in ??
    tx.order_amount ??
    0;
  return parseFloat(v) || 0;
}

/**
 * Get transaction list from Sepay API response (support multiple response shapes).
 */
function getTransactionsFromResponse(data) {
  if (!data || typeof data !== "object") return [];
  return (
    data.transactions ??
    data.docs ??
    data.data ??
    data.items ??
    (Array.isArray(data) ? data : [])
  );
}

/**
 * Check if a payment was received via Sepay by matching transaction note.
 * Tries full note (ORIONA-DEPOSIT-{uuid}) then UUID only.
 * @param {string} transactionNote - The note user included (e.g. ORIONA-DEPOSIT-abc-123)
 * @param {string} uuidOnly - Just the UUID part for fallback matching
 * @returns {Promise<{ amount: number, bank_ref: string, paid_at: string } | null>}
 */
async function checkPaymentViaSepay(transactionNote, uuidOnly) {
  const apiKey = (process.env.SEPAY_API_KEY || "").trim();
  if (!apiKey) {
    console.warn("[PAYMENT] SEPAY_API_KEY not set or empty");
    return null;
  }
  const auth = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
  const headers = { Authorization: auth, "Content-Type": "application/json" };
  const searchFull = normalizeForMatch(transactionNote);
  const searchUuid = uuidOnly ? normalizeForMatch(uuidOnly) : "";

  try {
    const params = { limit: 100 };
    const response = await axios.get(SEPAY_API_URL, {
      headers,
      params,
      timeout: 15000,
    });
    if (response.status !== 200) {
      console.warn("[PAYMENT] Sepay API response status:", response.status, "url:", SEPAY_API_URL);
      return null;
    }
    const data = response.data || {};
    const dataWrapper = data.data && typeof data.data === "object" ? data.data : data;
    let list = getTransactionsFromResponse(data);
    if (!Array.isArray(list)) list = getTransactionsFromResponse(dataWrapper);
    if (!Array.isArray(list)) list = [];
    for (const tx of list) {
      const content = getTxContent(tx);
      const matchFull = searchFull && content.includes(searchFull);
      const matchUuid = searchUuid && content.includes(searchUuid);
      if (matchFull || matchUuid) {
        const amount = getTxAmountIn(tx);
        return {
          amount,
          bank_ref: String(tx.id ?? tx.transaction_id ?? tx.transId ?? tx.reference ?? ""),
          paid_at: tx.transaction_date ?? tx.transactionDate ?? tx.transDate ?? tx.date ?? tx.createdAt ?? "",
        };
      }
    }
  } catch (err) {
    console.error("[PAYMENT] Sepay API error:", err.message);
    if (err.response) {
      const status = err.response.status;
      const body = err.response.data;
      const preview = typeof body === "string" ? body.slice(0, 150) : JSON.stringify(body).slice(0, 150);
      console.warn("[PAYMENT] Sepay response:", status, preview);
      if (status === 401) {
        console.warn("[PAYMENT] Invalid or expired SEPAY_API_KEY. Check .env and my.sepay.vn API key.");
      }
    }
  }
  return null;
}

/**
 * POST /api/payment/verify
 * Body: { amount: number (VND), uuid: string }
 * Transaction note is always: ORIONA-DEPOSIT-{UUID}
 * Verifies payment via Sepay, then credits user balance (find by uuid), VND -> USD.
 */
exports.verifyPayment = async (req, res) => {
  const { amount: amountBody, uuid: userUuid } = req.body || {};
  const expectedAmount = amountBody != null ? parseFloat(amountBody) : null;
  const uuid = (userUuid || "").trim();
  const note = `ORIONA-DEPOSIT-${uuid}`;

  if (expectedAmount == null || isNaN(expectedAmount) || expectedAmount < 1000) {
    return res.status(400).json({
      success: false,
      error: "A valid amount (min 1,000 VND) is required",
    });
  }
  if (!uuid) {
    return res.status(400).json({
      success: false,
      error: "User identifier (uuid) is required",
    });
  }

  let payment = null;
  const maxAttempts = 3;
  const delayMs = 20000;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    payment = await checkPaymentViaSepay(note, uuid);
    if (payment) break;
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  try {
    if (!payment) {
      return res.status(404).json({
        success: false,
        error:
          "Payment not found. We checked the Sepay API 3 times. " +
          "Ensure you transferred the exact amount and used this transfer note: " +
          note +
          ". Bank transfers can take 2–5 minutes to appear; try again in a few minutes.",
      });
    }

    const receivedAmount = payment.amount;
    const tolerance = 1;
    if (Math.abs(receivedAmount - expectedAmount) > tolerance) {
      return res.status(404).json({
        success: false,
        error: "Amount does not match. Please transfer exactly " + expectedAmount.toLocaleString("en-US") + " VND and include the transaction code in the note.",
      });
    }

    const [users] = await db.execute("SELECT id, balance FROM users WHERE uuid = ?", [uuid]);
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    const user = users[0];
    const amountUsd = expectedAmount / VND_TO_USD_RATE;
    const newBalance = parseFloat(user.balance || 0) + amountUsd;

    await db.execute("UPDATE users SET balance = ? WHERE id = ?", [newBalance, user.id]);
    await db.execute(
      "INSERT INTO transactions (user_id, type, amount, fee, status) VALUES (?, 'DEPOSIT', ?, 0, 'COMPLETED')",
      [user.id, amountUsd],
    );
    try {
      getIO().to(`user_${user.id}`).emit("BALANCE_UPDATE", { balance: newBalance });
    } catch (e) {
      /* ignore */
    }

    return res.json({
      success: true,
      message: "Payment verified successfully",
      new_balance: newBalance,
      payment: {
        amount: payment.amount,
        amount_usd: amountUsd,
        transaction_note: note,
        bank_ref: payment.bank_ref,
        paid_at: payment.paid_at,
      },
    });
  } catch (err) {
    console.error("[PAYMENT] verify error:", err.message);
    return res.status(500).json({
      success: false,
      error: "Unable to verify payment. Please try again later.",
    });
  }
};

/**
 * GET /api/payment/balance/:uuid
 * Returns current balance for the withdraw page (no auth; uuid identifies user).
 */
exports.getBalanceByUuid = async (req, res) => {
  const uuid = (req.params.uuid || "").trim();
  if (!uuid) {
    return res.status(400).json({ error: "UUID is required" });
  }
  try {
    const [users] = await db.execute("SELECT id, balance FROM users WHERE uuid = ?", [uuid]);
    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }
    const balance = parseFloat(users[0].balance || 0);
    return res.json({ balance });
  } catch (err) {
    console.error("[PAYMENT] getBalance error:", err.message);
    return res.status(500).json({ error: "Unable to fetch balance" });
  }
};

/**
 * GET /api/payment/user/:uuid
 * Returns user email for the payment page (so page can show fixed email, no input).
 */
exports.getPaymentUserByUuid = async (req, res) => {
  const uuid = (req.params.uuid || "").trim();
  if (!uuid) {
    return res.status(400).json({ error: "UUID is required" });
  }
  try {
    const [users] = await db.execute("SELECT email FROM users WHERE uuid = ?", [uuid]);
    if (users.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json({ email: users[0].email || "" });
  } catch (err) {
    console.error("[PAYMENT] getPaymentUser error:", err.message);
    return res.status(500).json({ error: "Unable to fetch user" });
  }
};

/**
 * POST /api/payment/withdraw
 * Body: { uuid: string, amount: number (USD), bank_name?: string, account_number?: string }
 * Deducts balance and creates WITHDRAW transaction.
 */
exports.withdraw = async (req, res) => {
  const { uuid: userUuid, amount: amountBody, bank_name, account_number } = req.body || {};
  const uuid = (userUuid || "").trim();
  const amountUsd = amountBody != null ? parseFloat(amountBody) : null;

  if (!uuid) {
    return res.status(400).json({ success: false, error: "User identifier (uuid) is required" });
  }
  if (amountUsd == null || isNaN(amountUsd) || amountUsd <= 0) {
    return res.status(400).json({ success: false, error: "A valid amount (USD) greater than 0 is required" });
  }

  try {
    const [users] = await db.execute("SELECT id, balance FROM users WHERE uuid = ?", [uuid]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = users[0];
    const currentBalance = parseFloat(user.balance || 0);
    if (currentBalance < amountUsd) {
      return res.status(400).json({
        success: false,
        error: "Insufficient balance. Current balance: $" + currentBalance.toFixed(2),
      });
    }

    const newBalance = currentBalance - amountUsd;
    await db.execute("UPDATE users SET balance = ? WHERE id = ?", [newBalance, user.id]);
    await db.execute(
      "INSERT INTO transactions (user_id, type, amount, fee, status) VALUES (?, 'WITHDRAW', ?, 0, 'COMPLETED')",
      [user.id, amountUsd]
    );

    return res.json({
      success: true,
      message: "Withdrawal request submitted. Funds will be transferred to your bank account.",
      new_balance: newBalance,
      withdrawal: { amount_usd: amountUsd, bank_name: bank_name || "", account_number: account_number || "" },
    });
  } catch (err) {
    console.error("[PAYMENT] withdraw error:", err.message);
    return res.status(500).json({
      success: false,
      error: "Unable to process withdrawal. Please try again later.",
    });
  }
};
