import React, { useState, useEffect, useCallback } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { admin, getHealth } from "../api";
import PriceChart from "../components/PriceChart";
import "./Dashboard.css";

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", {
    style: "decimal",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

/** Fragment/asset price with 4 decimals (e.g. 0.5876, 0.5789) */
function formatPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0.0000";
  return v.toFixed(4);
}

function lastNDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function fillSeries(serverSeries, keyFields, days) {
  const dates = lastNDays(days);
  const byDate = {};
  (serverSeries || []).forEach((row) => {
    const d = row && row.date != null ? String(row.date).slice(0, 10) : "";
    if (d) byDate[d] = { ...row };
  });
  const defaults = {};
  keyFields.forEach((k) => (defaults[k] = 0));
  return dates.map((date) => {
    const row = { date, ...defaults, ...(byDate[date] || {}) };
    keyFields.forEach((k) => {
      const v = row[k];
      row[k] = typeof v === "number" && !Number.isNaN(v) ? v : Number(v) || 0;
    });
    return row;
  });
}

const CHART_COLORS = {
  newUsers: "#818cf8",
  totalUsers: "#34d399",
  revenue: "#f59e0b",
  deposits: "#22d3ee",
  count: "#a78bfa",
};

const DAY_OPTIONS = [7, 30, 90];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [days, setDays] = useState(30);
  const [userGrowth, setUserGrowth] = useState({ series: [] });
  const [financialGrowth, setFinancialGrowth] = useState({ series: [] });
  const [databaseStatus, setDatabaseStatus] = useState({ series: [] });
  const [chartsLoading, setChartsLoading] = useState(true);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);
  const [botsStatus, setBotsStatus] = useState({ bots: [] });
  const [botPriceHistory, setBotPriceHistory] = useState({});
  const [botActivityLog, setBotActivityLog] = useState([]);
  const [stoppingAssetId, setStoppingAssetId] = useState(null);
  const [health, setHealth] = useState({ status: "unknown", db: false });
  const [dangerZoneOpen, setDangerZoneOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    let cancelled = false;
    admin
      .financialReport()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const loadCharts = useCallback(() => {
    setChartsLoading(true);
    Promise.allSettled([
      admin.userGrowth(days),
      admin.financialGrowth(days),
      admin.databaseStatus(),
    ])
      .then(([ugResult, fgResult, dbResult]) => {
        setUserGrowth(ugResult.status === "fulfilled" && ugResult.value && Array.isArray(ugResult.value.series) ? ugResult.value : { series: [] });
        setFinancialGrowth(fgResult.status === "fulfilled" && fgResult.value && Array.isArray(fgResult.value.series) ? fgResult.value : { series: [] });
        setDatabaseStatus(dbResult.status === "fulfilled" && dbResult.value && Array.isArray(dbResult.value.series) ? dbResult.value : { series: [] });
      })
      .catch(() => {
        setUserGrowth({ series: [] });
        setFinancialGrowth({ series: [] });
        setDatabaseStatus({ series: [] });
      })
      .finally(() => setChartsLoading(false));
  }, [days]);

  useEffect(() => {
    if (!loading) loadCharts();
  }, [loading, loadCharts]);

  const loadBots = useCallback(() => {
    admin.botsStatus().then((data) => setBotsStatus(data)).catch(() => setBotsStatus({ bots: [] }));
  }, []);

  useEffect(() => {
    loadBots();
    const t = setInterval(loadBots, 15000);
    return () => clearInterval(t);
  }, [loadBots]);

  const loadBotActivityLog = useCallback(() => {
    admin
      .botsActivityLog(100)
      .then((res) => setBotActivityLog(Array.isArray(res?.entries) ? res.entries : []))
      .catch(() => setBotActivityLog([]));
  }, []);

  useEffect(() => {
    loadBotActivityLog();
    const t = setInterval(loadBotActivityLog, 8000);
    return () => clearInterval(t);
  }, [loadBotActivityLog]);

  const loadHealth = useCallback(() => {
    getHealth().then(setHealth).catch(() => setHealth({ status: "error", db: false }));
  }, []);
  useEffect(() => {
    loadHealth();
    const t = setInterval(loadHealth, 30000);
    return () => clearInterval(t);
  }, [loadHealth]);

  const handleExportCsv = useCallback(() => {
    if (!data) return;
    setExportingCsv(true);
    try {
      const rows = [
        ["Metric", "Value"],
        ["Total users", data.totalUsers],
        ["Money in (deposits)", data.moneyIn],
        ["Platform revenue", data.platformRevenue],
        ["User vault", data.userVault],
        ["Fragments circulating", data.fragmentsCirculating],
        ["New users today", data.newUsersToday ?? 0],
        ["Transactions (24h)", data.transactionsLast24h ?? 0],
        ["Volume (24h)", data.volumeLast24h ?? 0],
        ["Fees (24h)", data.feesLast24h ?? 0],
        ["Report time", data.timestamp ? new Date(data.timestamp).toISOString() : ""],
      ];
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `oriona-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  }, [data]);

  const handleStopBot = useCallback(
    async (assetId) => {
      setStoppingAssetId(assetId);
      try {
        await admin.stopBot(assetId);
        await loadBots();
      } catch (err) {
        console.error("Stop bot failed:", err);
      } finally {
        setStoppingAssetId(null);
      }
    },
    [loadBots],
  );

  const loadBotPriceHistory = useCallback(async () => {
    const bots = botsStatus.bots || [];
    if (bots.length === 0) {
      setBotPriceHistory({});
      return;
    }
    const byId = {};
    await Promise.all(
      bots.map(async (bot) => {
        const id = Number(bot.assetId) || bot.assetId;
        const key = Number.isFinite(id) ? id : String(bot.assetId);
        try {
          const data = await admin.getAssetDetails(id);
          const hist = (data && data.price_history) || [];
          const points = hist.map((h) => ({
            price: Number(h.price) || 0,
            timestamp: h.timestamp != null ? h.timestamp : h.created_at,
          }));
          byId[key] = points;
          if (key !== id) byId[id] = points;
        } catch {
          byId[key] = [];
          if (key !== id) byId[id] = [];
        }
      })
    );
    setBotPriceHistory(byId);
  }, [botsStatus.bots]);

  useEffect(() => {
    if (!(botsStatus.bots && botsStatus.bots.length)) {
      setBotPriceHistory({});
      return;
    }
    loadBotPriceHistory();
    const t = setInterval(loadBotPriceHistory, 10000); // Refetch every 10s so chart updates with engine
    return () => clearInterval(t);
  }, [botsStatus.bots, loadBotPriceHistory]);

  const handleDeleteAllProjects = useCallback(() => {
    if (
      !window.confirm(
        "This will delete ALL projects: clear the entire database and all files in /public/uploads. This cannot be undone. Continue?"
      )
    )
      return;
    setDeleteAllLoading(true);
    admin
      .deleteAllProjects()
      .then(() => {
        setData(null);
        setLoading(true);
        setError(null);
        admin
          .financialReport()
          .then((res) => setData(res))
          .catch((err) => setError(err.message))
          .finally(() => {
            setLoading(false);
            loadCharts();
          });
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => setDeleteAllLoading(false));
  }, [loadCharts]);

  if (loading) {
    return (
      <div className="dashboard-page">
        <h1 className="page-title">Overview</h1>
        <div className="dashboard-loading">Loading server data…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-page">
        <h1 className="page-title">Overview</h1>
        <div className="dashboard-error">{error}</div>
      </div>
    );
  }

  const cards = [
    {
      title: "Total users",
      value: formatMoney(data.totalUsers),
      subtitle: "Registered accounts",
      icon: "👥",
    },
    {
      title: "Money in (deposits)",
      value: `$${formatMoney(data.moneyIn)}`,
      subtitle: "Total deposits",
      icon: "📥",
    },
    {
      title: "Platform revenue",
      value: `$${formatMoney(data.platformRevenue)}`,
      subtitle: "Fees from BUY transactions",
      icon: "💰",
    },
    {
      title: "User vault",
      value: `$${formatMoney(data.userVault)}`,
      subtitle: "Total user balances",
      icon: "🏦",
    },
    {
      title: "Fragments circulating",
      value: formatMoney(data.fragmentsCirculating),
      subtitle: "Fragments held in portfolios",
      icon: "🧩",
    },
  ];

  const userSeriesRaw = fillSeries(
    userGrowth.series || [],
    ["newUsers", "totalUsers"],
    days,
  );
  // Recompute cumulative totalUsers over filled series
  let running = 0;
  const userSeries = userSeriesRaw.map((row) => {
    running += Number(row.newUsers || 0);
    return { ...row, totalUsers: running };
  });
  const financialSeries = fillSeries(
    financialGrowth.series || [],
    ["revenue", "deposits"],
    days,
  );
  const dbSeries = databaseStatus.series || [];

  const chartClass = "dashboard-chart";
  const gridStroke = "rgba(255,255,255,0.06)";
  const tooltipStyle = {
    background: "rgba(15,15,26,0.95)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
  };

  return (
    <div className="dashboard-page">
      <header className="dashboard-hero">
        <div className="dashboard-header-row">
          <div>
            <h1 className="page-title">Overview</h1>
            <p className="page-desc">Server stats and Oriona platform health</p>
          </div>
          <div className="dashboard-hero-actions">
            <div className={`dashboard-health-badge ${health.status === "ok" ? "ok" : "degraded"}`} title={health.db ? "DB connected" : "DB error"}>
              <span className="health-dot" />
              {health.status === "ok" ? "System OK" : "Degraded"}
            </div>
            <button
              type="button"
              className="dashboard-export-btn"
              onClick={handleExportCsv}
              disabled={exportingCsv || !data}
              title="Export financial report as CSV"
            >
              {exportingCsv ? "Exporting…" : "Export CSV"}
            </button>
          </div>
        </div>
      </header>
      <div className="stat-cards">
        {cards.map((c) => (
          <div key={c.title} className="stat-card">
            <span className="stat-icon">{c.icon}</span>
            <div className="stat-content">
              <span className="stat-value">{c.value}</span>
              <span className="stat-title">{c.title}</span>
              <span className="stat-subtitle">{c.subtitle}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Bot activity log — all engine/bot events in overview */}
      <div className="chart-block bot-activity-log-block">
        <div className="chart-header">
          <h2 className="chart-title">Bot activity log</h2>
          <span className="bot-activity-log-count">{botActivityLog.length} entries</span>
        </div>
        <div className="bot-activity-log-list">
          {botActivityLog.length === 0 ? (
            <div className="bot-activity-log-empty">No bot activity yet. Set a target in Assets to see engine events here.</div>
          ) : (
            botActivityLog.map((entry, i) => (
              <div key={`${entry.timestamp}-${i}`} className={`bot-activity-log-entry bot-activity-log-${entry.event || "info"}`}>
                <span className="bot-activity-log-time">
                  {entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString(undefined, { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}
                </span>
                <span className="bot-activity-log-event">{entry.event || "—"}</span>
                <span className="bot-activity-log-msg">{entry.message || ""}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Bot progress — Ghost Protocol: price movement (always show section; bar charts when bots exist) */}
      <div className="chart-block bot-progress-block">
        <div className="chart-header">
          <h2 className="chart-title">Bot progress (Ghost Protocol) — Price movement</h2>
        </div>
        {botsStatus.bots && botsStatus.bots.length > 0 ? (
          <div className="bot-price-movement-grid">
            {botsStatus.bots.map((bot) => {
              const id = bot.assetId;
              const idNum = Number(id);
              const raw = botPriceHistory[idNum] ?? botPriceHistory[id] ?? botPriceHistory[String(id)] ?? [];
              const rawHistory = Array.isArray(raw) ? raw : [];
              const targetPrice = Number(bot.targetPrice) || 0;
              const currentPrice = Number(bot.currentPrice) || 0;
              const isCompleted = Boolean(bot.completedAt);
              const hasPriceData = rawHistory.length > 0 || (!isCompleted && Number.isFinite(currentPrice));
              const targetTimeDisplay = (bot.targetEndTime || bot.completedAt)
                ? new Date(bot.targetEndTime || bot.completedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" })
                : "";
              return (
                <div key={bot.id ?? id} className={`bot-price-card ${isCompleted ? "bot-price-card-completed" : ""}`}>
                  <div className="bot-price-card-header">
                    <span className="bot-price-card-name">{bot.assetName || `Asset #${id}`}</span>
                    <span className="bot-price-card-prices">
                      {isCompleted ? (
                        <span className="bot-price-card-mission-complete">
                          Mission complete — Target ${formatPrice(targetPrice)} at {targetTimeDisplay}
                        </span>
                      ) : (
                        <>
                          ${formatPrice(currentPrice)} → ${formatPrice(targetPrice)}
                          {bot.durationMinutes ? ` · ${bot.durationMinutes} min` : ""}
                          {bot.isActiveInEngine && <span className="bot-price-card-live"> · Live</span>}
                        </>
                      )}
                    </span>
                  </div>
                  {!isCompleted && (
                    <div className="bot-price-card-chart" style={hasPriceData ? { height: 240 } : undefined}>
                      <PriceChart
                        data={rawHistory}
                        currentPrice={hasPriceData ? currentPrice : null}
                        height={200}
                        className="bot-price-card-price-chart"
                      />
                    </div>
                  )}
                  {isCompleted && (
                    <div className="bot-price-card-mission-only">
                      <span className="bot-price-card-mission-badge">Mission complete</span>
                      <span className="bot-price-card-mission-detail">Target ${formatPrice(targetPrice)} at {targetTimeDisplay}</span>
                    </div>
                  )}
                  {!isCompleted && (
                    <div className="bot-price-card-actions">
                      <button
                        type="button"
                        className="bot-price-card-stop"
                        onClick={() => handleStopBot(id)}
                        disabled={stoppingAssetId === id}
                      >
                        {stoppingAssetId === id ? "Stopping…" : "Stop bot"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bot-price-movement-empty">
            No active or recent bots. Set a target in <strong>Assets</strong> to see price movement here.
          </div>
        )}
      </div>

      <div className="dashboard-charts">
        <div className="chart-block">
          <div className="chart-header">
            <h2 className="chart-title">User growth</h2>
            <div className="chart-days">
              {DAY_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={days === d ? "chart-day active" : "chart-day"}
                  onClick={() => setDays(d)}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          {chartsLoading ? (
            <div className="chart-placeholder">Loading…</div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={userSeries} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
                  tickFormatter={(v) => (v ? v.slice(5) : "")}
                />
                <YAxis tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(v) => v}
                  formatter={(value) => [Number(value).toLocaleString(), null]}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(v) => (v === "newUsers" ? "New users" : "Cumulative (in range)")}
                />
                <Line
                  type="monotone"
                  dataKey="newUsers"
                  name="newUsers"
                  stroke={CHART_COLORS.newUsers}
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="totalUsers"
                  name="totalUsers"
                  stroke={CHART_COLORS.totalUsers}
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-block">
          <div className="chart-header">
            <h2 className="chart-title">Financial growth</h2>
            <div className="chart-days">
              {DAY_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={days === d ? "chart-day active" : "chart-day"}
                  onClick={() => setDays(d)}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          {chartsLoading ? (
            <div className="chart-placeholder">Loading…</div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={financialSeries} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
                  tickFormatter={(v) => (v ? v.slice(5) : "")}
                />
                <YAxis tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(v) => v}
                  formatter={(value) => [`$${Number(value).toLocaleString()}`, null]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (fees)"
                  stackId="1"
                  stroke={CHART_COLORS.revenue}
                  fill={CHART_COLORS.revenue}
                  fillOpacity={0.4}
                />
                <Area
                  type="monotone"
                  dataKey="deposits"
                  name="Deposits"
                  stackId="2"
                  stroke={CHART_COLORS.deposits}
                  fill={CHART_COLORS.deposits}
                  fillOpacity={0.4}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="chart-block">
          <div className="chart-header">
            <h2 className="chart-title">Database status</h2>
          </div>
          {chartsLoading ? (
            <div className="chart-placeholder">Loading…</div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={dbSeries}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 60, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={56}
                  tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [Number(value).toLocaleString(), "Rows"]}
                />
                <Bar dataKey="count" name="Rows" fill={CHART_COLORS.count} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {data.timestamp && (
        <p className="dashboard-timestamp">
          Last updated: {new Date(data.timestamp).toLocaleString()}
        </p>
      )}

      <div className="dashboard-danger-zone">
        <button
          type="button"
          className="danger-zone-toggle"
          onClick={() => setDangerZoneOpen((o) => !o)}
          aria-expanded={dangerZoneOpen}
        >
          {dangerZoneOpen ? "▼" : "▶"} Danger zone
        </button>
        {dangerZoneOpen && (
          <div className="danger-zone-content">
            <p className="danger-zone-desc">Clear all database tables and uploads. This cannot be undone.</p>
            <button
              type="button"
              className="dashboard-delete-all-btn"
              onClick={handleDeleteAllProjects}
              disabled={deleteAllLoading}
            >
              {deleteAllLoading ? "Clearing…" : "Delete all projects"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
