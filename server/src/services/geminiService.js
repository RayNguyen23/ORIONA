/**
 * ORIONA Gemini AI Service
 * Uses Google Gemini API to automate admin tasks: answer questions, summarize data, execute safe actions.
 * Set GEMINI_API_KEY in .env to enable.
 * When the model requests an action (set_bot_target, stop_bot, add_budget, manage_user_status), we execute it and return results.
 */

const db = require("../config/db");
const engineService = require("./engineService");
const adminActionService = require("./adminActionService");

const SYSTEM_PROMPT = `You are an admin assistant for ORIONA, a fractional 3D asset trading platform.
You have access to the current platform context (stats, users, transactions, assets, bots).
Answer questions concisely. When asked to summarize or report, use the context provided.
When the user asks you to perform an action (set a bot target, stop a bot, add budget to a user, manage user status), use the provided tools to execute it. Only call tools when the user clearly requests that action and you have the needed parameters (e.g. asset ID, user ID, amount). Use context to infer IDs when reasonable.
Do not make up numbers; use only the context provided. If context is missing, say so.`;

/**
 * Tool declarations for Gemini function calling (safe admin actions only).
 */
const TOOL_DECLARATIONS = [
  {
    name: "set_bot_target",
    description: "Set the Ghost Protocol bot target for an asset: target price and duration in minutes. Use when the user asks to set a bot target, drive price, or activate bot for an asset.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        assetId: { type: "integer", description: "Asset ID (from context.assets)" },
        targetPrice: { type: "number", description: "Target fragment price" },
        durationMinutes: { type: "integer", description: "Duration in minutes (default 60)" },
      },
      required: ["assetId", "targetPrice"],
    },
  },
  {
    name: "stop_bot",
    description: "Stop the bot for a given asset. Use when the user asks to stop the bot for an asset.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        assetId: { type: "integer", description: "Asset ID" },
      },
      required: ["assetId"],
    },
  },
  {
    name: "add_budget",
    description: "Add balance (credit) to a user. Use when the user asks to add budget, credit, or deposit for a user.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        userId: { type: "integer", description: "User ID" },
        amount: { type: "number", description: "Amount to add (positive number)" },
      },
      required: ["userId", "amount"],
    },
  },
  {
    name: "manage_user_status",
    description: "Change user status: ACTIVE, BANNED (or BAN), or RESET (reset balance to 5000 and clear portfolios). Use when the user asks to ban, activate, or reset a user.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        userId: { type: "integer", description: "User ID" },
        action: { type: "string", enum: ["ACTIVE", "BANNED", "BAN", "RESET"], description: "ACTIVE, BANNED/BAN, or RESET" },
      },
      required: ["userId", "action"],
    },
  },
];

/**
 * Build JSON context for Gemini (financial summary, user count, recent stats, bots).
 */
async function getContext() {
  const context = {
    timestamp: new Date().toISOString(),
    platform: "ORIONA",
  };
  try {
    const [deposits] = await db.execute("SELECT SUM(amount) as total FROM transactions WHERE type = 'DEPOSIT'");
    const [revenue] = await db.execute("SELECT SUM(fee) as total FROM transactions WHERE type = 'BUY'");
    const [users] = await db.execute("SELECT COUNT(*) as total, SUM(balance) as vault FROM users");
    const [inventory] = await db.execute("SELECT SUM(fragment_count) as total_sold FROM portfolios");
    const [newToday] = await db.execute("SELECT COUNT(*) as total FROM users WHERE created_at >= CURDATE()");
    const [tx24h] = await db.execute(
      "SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as volume FROM transactions WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)"
    );
    const [assets] = await db.execute("SELECT id, name, fragment_price, total_value, apy, status FROM assets WHERE status = 'LISTED' ORDER BY id DESC LIMIT 20");
    context.totalUsers = users[0]?.total || 0;
    context.userVault = users[0]?.vault || 0;
    context.moneyIn = deposits[0]?.total || 0;
    context.platformRevenue = revenue[0]?.total || 0;
    context.fragmentsCirculating = inventory[0]?.total_sold || 0;
    context.newUsersToday = newToday[0]?.total || 0;
    context.transactionsLast24h = tx24h[0]?.count || 0;
    context.volumeLast24h = tx24h[0]?.volume || 0;
    context.assets = (assets || []).map((a) => ({
      id: a.id,
      name: a.name,
      fragment_price: a.fragment_price,
      total_value: a.total_value,
      apy: a.apy,
    }));
    const engineAssets = engineService.assets || {};
    context.activeBots = Object.keys(engineAssets).filter((id) => {
      const a = engineAssets[id];
      return a && (a.target != null || (a.priceMatrix && a.priceMatrix.length > 0));
    });
  } catch (err) {
    context.error = err.message;
  }
  return context;
}

/**
 * Execute one function call and return result for the model (and for executed_actions).
 */
async function executeFunctionCall(fc) {
  const name = (fc.name || "").trim();
  const args = fc.args || {};
  try {
    const result = await adminActionService.executeAction(name, args);
    return { success: true, output: result, error: null };
  } catch (err) {
    return { success: false, output: null, error: err.message || "Action failed" };
  }
}

/**
 * Detect Gemini quota/rate-limit error and return a clean message + retryAfter (seconds).
 * Handles both Error instances and SDK plain objects: { error: { code: 429, message: "..." } }.
 */
function normalizeGeminiError(err) {
  const inner = err?.error;
  const msg =
    (inner && typeof inner.message === "string" && inner.message) ||
    (err && (err.message || err.statusMessage || (typeof err === "string" ? err : ""))) ||
    "";
  const isQuota =
    (inner && (Number(inner.code) === 429 || inner.status === "RESOURCE_EXHAUSTED")) ||
    err?.status === 429 ||
    (msg && (msg.includes("429") || msg.includes("quota") || msg.includes("RESOURCE_EXHAUSTED") || msg.toLowerCase().includes("rate limit")));
  if (!isQuota) return null;
  let retryAfter = null;
  const match = msg.match(/retry\s+in\s+([\d.]+)\s*s/i);
  if (match) retryAfter = Math.ceil(parseFloat(match[1]) || 0);
  if (retryAfter == null && inner?.details) {
    const retryInfo = inner.details.find((d) => d && d["@type"] && d["@type"].includes("RetryInfo"));
    const delay = retryInfo?.retryDelay;
    if (typeof delay === "string" && delay.endsWith("s")) retryAfter = Math.ceil(parseInt(delay, 10) || 0);
  }
  const e = new Error(
    "Gemini quota or rate limit exceeded. Try again in a few minutes or check your API plan at https://ai.google.dev/gemini-api/docs/rate-limits."
  );
  e.code = "GEMINI_QUOTA";
  e.status = 429;
  if (retryAfter) e.retryAfter = retryAfter;
  return e;
}

/**
 * Call Gemini with prompt and context; if the model requests actions, execute them and get a final reply.
 * Returns { reply, context, executed_actions }.
 */
async function query(userPrompt) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error("GEMINI_API_KEY (or GOOGLE_API_KEY) is not set. Add it in .env to enable AI.");
  }
  const context = await getContext();
  const contextStr = JSON.stringify(context, null, 2);
  const fullPrompt = `Current platform context (JSON):\n${contextStr}\n\nAdmin question or task:\n${userPrompt}`;

  const {
    GoogleGenAI,
    FunctionCallingConfigMode,
    createUserContent,
    createModelContent,
    createPartFromFunctionResponse,
  } = require("@google/genai");

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";

  const config = {
    systemInstruction: SYSTEM_PROMPT,
    maxOutputTokens: 1024,
    temperature: 0.3,
    tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingConfigMode.AUTO,
        allowedFunctionNames: TOOL_DECLARATIONS.map((t) => t.name),
      },
    },
  };

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: fullPrompt,
      config,
    });
  } catch (err) {
    const quotaErr = normalizeGeminiError(err);
    if (quotaErr) throw quotaErr;
    throw err;
  }

  const functionCalls = response.functionCalls;
  const executedActions = [];

  if (functionCalls && functionCalls.length > 0) {
    const resultParts = [];
    for (const fc of functionCalls) {
      const execResult = await executeFunctionCall(fc);
      executedActions.push({
        name: fc.name,
        args: fc.args,
        success: execResult.success,
        message: execResult.success ? execResult.output?.message : execResult.error,
      });
      const payload = execResult.success
        ? { output: execResult.output }
        : { error: execResult.error };
      resultParts.push(
        createPartFromFunctionResponse(
          fc.id || `call-${fc.name}`,
          fc.name || "",
          payload
        )
      );
    }

    const modelParts = response.candidates?.[0]?.content?.parts;
    if (modelParts && modelParts.length > 0) {
      const followUpContents = [
        createUserContent(fullPrompt),
        createModelContent(modelParts),
        createUserContent(resultParts),
      ];
      let followUp;
      try {
        followUp = await ai.models.generateContent({
          model,
          contents: followUpContents,
          config: {
            systemInstruction: SYSTEM_PROMPT,
            maxOutputTokens: 1024,
            temperature: 0.3,
          },
        });
      } catch (err) {
        const quotaErr = normalizeGeminiError(err);
        if (quotaErr) throw quotaErr;
        throw err;
      }
      const text = followUp?.text ?? followUp?.candidates?.[0]?.content?.parts?.[0]?.text;
      const reply = (text && typeof text === "string") ? text.trim() : "Actions were executed. See executed actions below.";
      return { reply, context, executed_actions: executedActions };
    }
  }

  const text = response?.text ?? response?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text || typeof text !== "string") {
    throw new Error("Gemini returned no text.");
  }
  return { reply: text.trim(), context, executed_actions: executedActions };
}

module.exports = { getContext, query };
