/**
 * ORIONA Admin Action Service
 * Executable admin actions (bot target, stop bot, add budget, manage user).
 * Used by admin controller and by Gemini AI automation.
 */

const db = require("../config/db");
const engineService = require("../services/engineService");
const assetModel = require("../models/assetModel");
const { getIO } = require("../config/socket");

/**
 * Set bot target for an asset. Returns { success, message } or throws.
 */
async function setBotTarget({ assetId, targetPrice, durationMinutes }) {
  const v_assetId = parseInt(assetId, 10);
  const v_targetPrice = parseFloat(targetPrice);
  const v_duration = parseInt(durationMinutes, 10) || 60;

  if (isNaN(v_assetId) || isNaN(v_targetPrice)) {
    throw new Error("Invalid parameters for Bot target: assetId and targetPrice required.");
  }

  const idNum = Number(v_assetId);
  const inEngine = engineService.assets && engineService.assets[idNum];
  if (!inEngine && engineService.syncAssetFromDB) {
    const assetRow = await assetModel.findById(v_assetId);
    if (assetRow) {
      await engineService.syncAssetFromDB(
        v_assetId,
        assetRow.fragment_price,
        assetRow.apy,
      );
    } else {
      throw new Error("Asset not found");
    }
  }

  if (engineService && typeof engineService.setTarget === "function") {
    engineService.setTarget(v_assetId, v_targetPrice, v_duration);
  }

  await db.execute(
    `INSERT INTO bot_trajectories (asset_id, target_price, duration_minutes) VALUES (?, ?, ?)`,
    [v_assetId, v_targetPrice, v_duration],
  );

  return {
    success: true,
    message: `Ghost Protocol activated for Asset #${v_assetId} → $${Number(v_targetPrice).toFixed(4)} (${v_duration} min)`,
  };
}

/**
 * Stop bot for an asset. Returns { success, message } or throws.
 */
async function stopBot({ assetId }) {
  const id = parseInt(assetId, 10);
  if (isNaN(id)) throw new Error("Invalid assetId");

  if (engineService.clearTarget) {
    engineService.clearTarget(id);
  }
  await db.execute(
    "UPDATE bot_trajectories SET is_active = 0 WHERE asset_id = ?",
    [id],
  );
  return { success: true, message: `Bot stopped for Asset #${id}` };
}

/**
 * Add budget (credit) to a user. Returns { success, message } or throws.
 */
async function addBudget({ userId, amount }) {
  const numAmount = parseFloat(amount);
  const id = parseInt(userId, 10);

  if (!id || id < 1 || !Number.isFinite(numAmount) || numAmount <= 0) {
    throw new Error("Valid userId and positive amount required");
  }

  const [[user]] = await db.execute("SELECT id, balance FROM users WHERE id = ?", [id]);
  if (!user) throw new Error("User not found");

  const currentBalance = parseFloat(user.balance || 0);
  const newBalance = currentBalance + numAmount;

  await db.execute("UPDATE users SET balance = ? WHERE id = ?", [newBalance, id]);
  await db.execute(
    "INSERT INTO transactions (user_id, type, amount, fee, status) VALUES (?, 'DEPOSIT', ?, 0, 'COMPLETED')",
    [id, numAmount],
  );
  try {
    if (getIO()) getIO().to(`user_${id}`).emit("BALANCE_UPDATE", { balance: newBalance });
  } catch (e) {
    /* ignore */
  }

  return {
    success: true,
    message: `Added $${numAmount.toFixed(2)} to user ${id}. New balance: $${newBalance.toFixed(2)}`,
  };
}

/**
 * Manage user status: ACTIVE | BANNED | RESET. Returns { success, message } or throws.
 */
async function manageUserStatus({ userId, action }) {
  const id = parseInt(userId, 10);
  if (!id || id < 1) throw new Error("Valid userId required");
  let a = String(action || "").toUpperCase();
  if (a === "BAN") a = "BANNED";
  if (!["ACTIVE", "BANNED", "RESET"].includes(a)) {
    throw new Error("action must be ACTIVE, BANNED (or BAN), or RESET");
  }

  if (a === "RESET") {
    await db.execute(
      "UPDATE users SET balance = 5000, earnings = 0 WHERE id = ?",
      [id],
    );
    await db.execute("DELETE FROM portfolios WHERE user_id = ?", [id]);
  } else if (a === "BANNED") {
    await db.execute("UPDATE users SET status = 'BANNED' WHERE id = ?", [id]);
  } else {
    await db.execute("UPDATE users SET status = 'ACTIVE' WHERE id = ?", [id]);
  }

  const msg = a === "RESET" ? "reset" : a === "BANNED" ? "banned" : "activated";
  return { success: true, message: `User ${id} has been ${msg}` };
}

/**
 * Execute a single whitelisted action by name and args. Returns { success, message } or throws.
 */
async function executeAction(actionName, args) {
  switch (actionName) {
    case "set_bot_target":
      return setBotTarget(args);
    case "stop_bot":
      return stopBot(args);
    case "add_budget":
      return addBudget(args);
    case "manage_user_status":
      return manageUserStatus(args);
    default:
      throw new Error(`Unknown action: ${actionName}`);
  }
}

module.exports = {
  setBotTarget,
  stopBot,
  addBudget,
  manageUserStatus,
  executeAction,
};
