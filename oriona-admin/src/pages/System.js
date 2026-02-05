import React, { useState, useEffect, useCallback } from "react";
import { getHealth } from "../api";
import "./Dashboard.css";

export default function System() {
  const [health, setHealth] = useState({ status: "unknown", db: false });
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    getHealth()
      .catch(() => ({ status: "error", db: false }))
      .then(setHealth)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  if (loading && health.status === "unknown") {
    return (
      <div className="dashboard-page">
        <h1 className="page-title">System</h1>
        <div className="dashboard-loading">Loading system status…</div>
      </div>
    );
  }

  const dbOk = health.db === true;
  const statusOk = health.status === "ok";

  return (
    <div className="dashboard-page">
      <h1 className="page-title">System</h1>
      <p className="page-desc">Server health, database, and engine status</p>

      <div className="stat-cards" style={{ marginBottom: "1.5rem" }}>
        <div className={`stat-card ${statusOk ? "stat-card-ok" : "stat-card-degraded"}`}>
          <span className="stat-icon">{statusOk ? "✅" : "⚠️"}</span>
          <div className="stat-content">
            <span className="stat-value">{statusOk ? "Healthy" : "Degraded"}</span>
            <span className="stat-title">Server status</span>
            <span className="stat-subtitle">{statusOk ? "API responding" : "Check server / health endpoint"}</span>
          </div>
        </div>
        <div className={`stat-card ${dbOk ? "stat-card-ok" : "stat-card-degraded"}`}>
          <span className="stat-icon">{dbOk ? "🗄️" : "❌"}</span>
          <div className="stat-content">
            <span className="stat-value">{dbOk ? "Connected" : "Error"}</span>
            <span className="stat-title">Database</span>
            <span className="stat-subtitle">{dbOk ? "MySQL reachable" : "Connection failed"}</span>
          </div>
        </div>
      </div>

      <div className="chart-block" style={{ maxWidth: "560px" }}>
        <div className="chart-header">
          <h2 className="chart-title">Health check</h2>
          <button type="button" className="table-refresh" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
        <dl className="system-dl">
          <dt>Status</dt>
          <dd><code>{health.status || "unknown"}</code></dd>
          <dt>Database</dt>
          <dd><code>{health.db ? "ok" : "error"}</code></dd>
          <dt>Server time (approx)</dt>
          <dd><code>{new Date().toISOString()}</code></dd>
        </dl>
      </div>

      <p className="dashboard-timestamp" style={{ marginTop: "1.5rem" }}>
        Auto-refresh every 15s. Use <strong>Overview</strong> for charts.
      </p>
    </div>
  );
}
