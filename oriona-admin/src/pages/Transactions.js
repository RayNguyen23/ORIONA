import React, { useState, useEffect, useCallback } from "react";
import { admin } from "../api";
import "./Table.css";

function formatMoney(n) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n) || 0);
}

const TYPES = ["", "BUY", "SELL", "DIVIDEND", "DEPOSIT", "RESET", "WITHDRAW"];

export default function Transactions() {
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0 });
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [userIdFilter, setUserIdFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = { page: pagination.page, limit: pagination.limit };
    if (typeFilter) params.type = typeFilter;
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    if (userIdFilter) params.userId = userIdFilter;
    admin
      .listTransactions(params)
      .then((res) => {
        setTransactions(res.transactions || []);
        setPagination((p) => ({ ...p, total: res.pagination?.total ?? 0 }));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [pagination.page, pagination.limit, typeFilter, fromDate, toDate, userIdFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(pagination.total / pagination.limit));
  const pageTotalAmount = transactions.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const pageTotalFee = transactions.reduce((s, t) => s + (Number(t.fee) || 0), 0);

  const handleExportCsv = () => {
    if (transactions.length === 0) return;
    setExportingCsv(true);
    try {
      const headers = ["id", "user_id", "user_email", "asset_id", "type", "amount", "fee", "status", "created_at"];
      const rows = transactions.map((t) =>
        headers.map((h) => `"${String(t[h] ?? "").replace(/"/g, '""')}"`).join(",")
      );
      const csv = [headers.join(","), ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `oriona-transactions-${fromDate || "all"}-${toDate || "all"}-page${pagination.page}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="table-page">
      <h1 className="page-title">Transactions</h1>
      <p className="page-desc">All Oriona platform transactions. Filter by type, date range, or user.</p>
      <div className="table-toolbar">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="table-select table-filter"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>{t || "All types"}</option>
          ))}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="table-date"
          title="From date"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="table-date"
          title="To date"
        />
        <input
          type="number"
          placeholder="User ID"
          value={userIdFilter}
          onChange={(e) => setUserIdFilter(e.target.value.replace(/\D/g, ""))}
          className="table-search table-search-narrow"
          min={1}
        />
        <button type="button" onClick={load} className="table-refresh" disabled={loading}>
          Refresh
        </button>
        <button
          type="button"
          className="table-export-btn"
          onClick={handleExportCsv}
          disabled={exportingCsv || transactions.length === 0}
          title="Export current page as CSV"
        >
          {exportingCsv ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      {error && <div className="table-error">{error}</div>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>User</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Fee</th>
              <th>Asset ID</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {loading && transactions.length === 0 ? (
              <tr>
                <td colSpan={8} className="table-loading">Loading…</td>
              </tr>
            ) : (
              transactions.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>
                    <span title={t.user_email}>{t.user_email || `#${t.user_id}`}</span>
                  </td>
                  <td><span className={`badge badge-type-${t.type}`}>{t.type}</span></td>
                  <td>${formatMoney(t.amount)}</td>
                  <td>${formatMoney(t.fee)}</td>
                  <td>{t.asset_id ?? "—"}</td>
                  <td><span className={`badge badge-${t.status}`}>{t.status}</span></td>
                  <td>{t.created_at ? new Date(t.created_at).toLocaleString() : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
          {transactions.length > 0 && (
            <tfoot className="table-summary-foot">
              <tr>
                <td colSpan={3} className="table-summary-label">Page totals</td>
                <td className="table-summary-amount">${formatMoney(pageTotalAmount)}</td>
                <td className="table-summary-amount">${formatMoney(pageTotalFee)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {totalPages > 1 && (
        <div className="table-pagination">
          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {totalPages} ({pagination.total} total)
          </span>
          <button
            type="button"
            disabled={pagination.page >= totalPages || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
