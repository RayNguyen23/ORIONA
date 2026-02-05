/**
 * ORIONA Admin Action Service
 * Executable admin actions (manage user status only).
 * Used by admin controller and by Gemini AI automation.
 */

const db = require("../config/db");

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
    case "manage_user_status":
      return manageUserStatus(args);
    default:
      throw new Error(`Unknown action: ${actionName}`);
  }
}

module.exports = {
  manageUserStatus,
  executeAction,
};
