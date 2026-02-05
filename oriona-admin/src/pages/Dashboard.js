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
