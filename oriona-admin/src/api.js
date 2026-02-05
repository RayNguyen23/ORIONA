/**
 * ORIONA Admin API client (highest security)
 * Base URL: server; optional X-Admin-Key when REACT_APP_ADMIN_API_KEY is set.
 */
const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:3001";
const ADMIN_API_KEY = process.env.REACT_APP_ADMIN_API_KEY || "";

function getToken() {
  return localStorage.getItem("oriona_admin_token");
}

function dispatchUnauthorized() {
  localStorage.removeItem("oriona_admin_token");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("oriona:unauthorized"));
  }
}

export async function login(email, password) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Login failed");
  return data;
}

export async function register(email, password) {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Registration failed");
  return data;
}

export async function getMe() {
  const token = getToken();
  if (!token) return null;
  const headers = { Authorization: `Bearer ${token}` };
  if (ADMIN_API_KEY) headers["X-Admin-Key"] = ADMIN_API_KEY;
  const res = await fetch(`${API_BASE}/api/auth/me`, { headers });
  if (res.status === 401) {
    dispatchUnauthorized();
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json();
  return data.user;
}

export async function api(path, options = {}) {
  const token = getToken();
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const headers = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(ADMIN_API_KEY && path.startsWith("/api/admin") && { "X-Admin-Key": ADMIN_API_KEY }),
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    dispatchUnauthorized();
    throw new Error("Session expired. Please log in again.");
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error(typeof data === "object" && data.error ? data.error : "Request failed");
    if (res.status === 429 && typeof data === "object" && data.retryAfter != null) err.retryAfter = data.retryAfter;
    throw err;
  }
  return data;
}

// Admin endpoints
export const admin = {
  financialReport: () => api("/api/admin/financial/report"),
  userGrowth: (days = 30) =>
    api(`/api/admin/stats/user-growth?days=${Math.min(365, Math.max(7, days))}`),
  financialGrowth: (days = 30) =>
    api(`/api/admin/stats/financial-growth?days=${Math.min(365, Math.max(7, days))}`),
  databaseStatus: () => api("/api/admin/stats/database"),
  listUsers: (params = {}) => {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v != null && v !== "")
    );
    const q = new URLSearchParams(clean).toString();
    return api(`/api/admin/users${q ? `?${q}` : ""}`);
  },
  listTransactions: (params = {}) => {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v != null && v !== "")
    );
    const q = new URLSearchParams(clean).toString();
    return api(`/api/admin/transactions${q ? `?${q}` : ""}`);
  },
  // Dashboard quick stats come from financialReport (newUsersToday, transactionsLast24h, etc.)
  manageUser: (userId, action) =>
    api("/api/admin/users/manage", { method: "POST", body: JSON.stringify({ userId, action }) }),
  addBudget: (userId, amount) =>
    api("/api/admin/users/add-budget", {
      method: "POST",
      body: JSON.stringify({ userId: Number(userId), amount: Number(amount) }),
    }),
  addAsset: (formData) => {
    const token = getToken();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (ADMIN_API_KEY) headers["X-Admin-Key"] = ADMIN_API_KEY;
    return fetch(`${API_BASE}/api/admin/assets/add`, {
      method: "POST",
      headers,
      body: formData,
    }).then(async (res) => {
      if (res.status === 401) {
        dispatchUnauthorized();
        throw new Error("Session expired. Please log in again.");
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Add asset failed");
      return data;
    });
  },
  setBotTarget: (assetId, targetPrice, durationMinutes) =>
    api("/api/admin/bots/set-target", {
      method: "POST",
      body: JSON.stringify({ assetId, targetPrice, durationMinutes }),
    }),
  setPriceMatrix: (assetId, matrix) =>
    api("/api/admin/bots/set-price-matrix", {
      method: "POST",
      body: JSON.stringify({ assetId: Number(assetId), matrix }),
    }),
  deleteAllAssets: () =>
    api("/api/admin/assets/all", { method: "DELETE" }),
  deleteAllProjects: () =>
    api("/api/admin/projects/all", { method: "DELETE" }),
  databaseTables: () => api("/api/admin/database/tables"),
  getTableData: (tableName, limit = 50, offset = 0) =>
    api(`/api/admin/database/tables/${tableName}?limit=${limit}&offset=${offset}`),
  updateTableRow: (tableName, id, updates) =>
    api("/api/admin/database/tables/" + tableName + "/rows", {
      method: "PUT",
      body: JSON.stringify({ id, ...updates }),
    }),
  deleteTableRow: (tableName, id) =>
    api("/api/admin/database/tables/" + tableName + "/rows/" + id, { method: "DELETE" }),
  copyTableRow: (tableName, id) =>
    api("/api/admin/database/tables/" + tableName + "/rows/copy", {
      method: "POST",
      body: JSON.stringify({ id }),
    }),
  databaseQuery: (key, query) =>
    api("/api/admin/database/query", {
      method: "POST",
      body: JSON.stringify({ key: key || "", query: query || undefined }),
    }),
  botsStatus: () => api("/api/admin/bots/status"),
  botsActivityLog: (limit) =>
    api(`/api/admin/bots/activity-log${limit != null ? `?limit=${limit}` : ""}`),
  stopBot: (assetId) =>
    api("/api/admin/bots/stop", {
      method: "POST",
      body: JSON.stringify({ assetId: Number(assetId) }),
    }),
  getAssetDetails: (id) => api(`/api/assets/details/${encodeURIComponent(id)}`),
  aiQuery: (prompt) =>
    api("/api/admin/ai/query", {
      method: "POST",
      body: JSON.stringify({ prompt: String(prompt).trim() }),
    }),
};

// Public asset list (no auth)
export function getAssets() {
  return fetch(`${API_BASE}/api/assets/all`).then((r) => r.json());
}

// Server health (no auth) — for admin System / Dashboard
export function getHealth() {
  return fetch(`${API_BASE}/health`).then((r) => r.json()).catch(() => ({ status: "error", db: false }));
}
