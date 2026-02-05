/**
 * ORIONA REDIS CONFIG (optional)
 * Used for rate limiting (multi-node), Socket.IO adapter (multi-node), and optional cache.
 * If REDIS_URL is not set, rate limiting uses in-memory store (single node only).
 */

let client = null;
let pubClient = null;
let subClient = null;

async function getClient() {
  if (client != null) return client;
  const url = process.env.REDIS_URL;
  if (!url || !url.trim()) return null;
  try {
    const redis = require("redis");
    client = redis.createClient({ url });
    client.on("error", (err) => console.error("[REDIS]", err && (err.message || err)));
    await client.connect();
    console.log("[REDIS] Connected.");
    return client;
  } catch (err) {
    console.error("[REDIS] Connect failed:", err.message);
    return null;
  }
}

function formatRedisError(err) {
  if (!err) return "connection error";
  if (err.name === "AggregateError" && Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((e) => e && (e.message || e.code || String(e))).join("; ");
  }
  return err.message || err.code || String(err);
}

function logRedisErrorOnce(label, err) {
  const msg = formatRedisError(err);
  if (!logRedisErrorOnce._logged) logRedisErrorOnce._logged = {};
  const key = label;
  if (logRedisErrorOnce._logged[key] === msg) return;
  logRedisErrorOnce._logged[key] = msg;
  console.error(`[REDIS ${label}]`, msg);
}

async function getPubSubClients() {
  if (pubClient != null) return { pubClient, subClient };
  const url = process.env.REDIS_URL;
  if (!url || !url.trim()) return { pubClient: null, subClient: null };
  try {
    const redis = require("redis");
    pubClient = redis.createClient({ url });
    subClient = pubClient.duplicate();
    pubClient.on("error", (err) => logRedisErrorOnce("pub", err));
    subClient.on("error", (err) => logRedisErrorOnce("sub", err));
    await pubClient.connect();
    await subClient.connect();
    console.log("[REDIS] Pub/Sub connected (Socket.IO adapter).");
    return { pubClient, subClient };
  } catch (err) {
    console.error("[REDIS] Pub/Sub connect failed:", formatRedisError(err));
    return { pubClient: null, subClient: null };
  }
}

function isRedisEnabled() {
  const url = process.env.REDIS_URL;
  return !!(url && url.trim());
}

module.exports = { getClient, getPubSubClients, isRedisEnabled };
