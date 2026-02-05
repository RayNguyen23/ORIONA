import React, { useState, useEffect, useCallback } from "react";
import { admin } from "../api";
import "./Database.css";

const PAGE_SIZE = 50;

function safeString(v) {
  if (v == null) return "";
  if (typeof v === "object" && v instanceof Date) return v.toISOString();
  return String(v);
}

export default function Database() {
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState(null);
  const [editRow, setEditRow] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [actionLoading, setActionLoading] = useState(false);
  const [queryWidgetOpen, setQueryWidgetOpen] = useState(false);
  const [queryKey, setQueryKey] = useState("");
  const [queryKeyInput, setQueryKeyInput] = useState("");
  const [queryKeyError, setQueryKeyError] = useState(null);
  const [querySql, setQuerySql] = useState("");
  const [queryOutput, setQueryOutput] = useState([]);
  const [queryRunning, setQueryRunning] = useState(false);

  const loadTables = useCallback(() => {
    setLoading(true);
    setError(null);
    admin
      .databaseTables()
      .then((data) => setTables(data.tables || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const loadTableData = useCallback(
    (tableName, off = 0) => {
      if (!tableName) return;
      setDataLoading(true);
      setError(null);
      admin
        .getTableData(tableName, PAGE_SIZE, off)
        .then((data) => {
          setRows(data.rows || []);
          setTotal(data.total || 0);
          setOffset(off);
        })
        .catch((err) => setError(err.message))
        .finally(() => setDataLoading(false));
    },
    [],
  );

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    if (selectedTable) loadTableData(selectedTable, 0);
  }, [selectedTable, loadTableData]);

  const handleSelectTable = (name) => {
    setSelectedTable(name);
    setEditRow(null);
  };

  const handleEdit = (row) => {
    setEditRow(row);
    const vals = {};
    Object.keys(row).forEach((k) => {
      vals[k] = row[k] == null ? "" : row[k];
    });
    setEditValues(vals);
  };

  const handleSaveEdit = async () => {
    if (!selectedTable || !editRow) return;
    const id = editRow.id;
    const updates = { ...editValues };
    delete updates.id;
    setActionLoading(true);
    try {
      await admin.updateTableRow(selectedTable, id, updates);
      setEditRow(null);
      loadTableData(selectedTable, offset);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemove = async (row) => {
    if (!selectedTable || !window.confirm("Delete this row? This cannot be undone.")) return;
    setActionLoading(true);
    try {
      await admin.deleteTableRow(selectedTable, row.id);
      loadTableData(selectedTable, offset);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopy = async (row) => {
    if (!selectedTable) return;
    setActionLoading(true);
    try {
      await admin.copyTableRow(selectedTable, row.id);
      loadTableData(selectedTable, 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenQueryWidget = () => {
    setQueryWidgetOpen(true);
    setQueryKey("");
    setQueryKeyInput("");
    setQueryKeyError(null);
    setQuerySql("");
    setQueryOutput([]);
  };

  const handleCloseQueryWidget = () => {
    setQueryWidgetOpen(false);
    setQueryKey("");
    setQueryKeyInput("");
    setQueryKeyError(null);
  };

  const handleSubmitQueryKey = async (e) => {
    e.preventDefault();
    setQueryKeyError(null);
    const key = (queryKeyInput || "").trim();
    if (!key) {
      setQueryKeyError("Enter the query key");
      return;
    }
    try {
      const data = await admin.databaseQuery(key);
      if (data && data.valid) {
        setQueryKey(key);
        setQueryOutput([{ type: "success", text: "Key accepted. You can run read-only queries (SELECT, SHOW, DESCRIBE, EXPLAIN)." }]);
      } else {
        setQueryKeyError("Invalid key");
      }
    } catch (err) {
      setQueryKeyError(err.message || "Invalid key");
    }
  };

  const handleRunQuery = async () => {
    const sql = (querySql || "").trim();
    if (!sql || !queryKey) return;
    setQueryRunning(true);
    setQueryOutput((prev) => [...prev, { type: "prompt", text: sql }]);
    try {
      const data = await admin.databaseQuery(queryKey, sql);
      if (data.error) {
        setQueryOutput((prev) => [...prev, { type: "error", text: data.error }]);
      } else if (data.columns && data.rows) {
        setQueryOutput((prev) => [
          ...prev,
          {
            type: "result",
            columns: data.columns,
            rows: data.rows,
            rowCount: data.rows.length,
          },
        ]);
      } else {
        setQueryOutput((prev) => [...prev, { type: "success", text: "OK" }]);
      }
    } catch (err) {
      setQueryOutput((prev) => [...prev, { type: "error", text: err.message || "Query failed" }]);
    } finally {
      setQueryRunning(false);
    }
  };

  const columns = rows.length ? Object.keys(rows[0]) : [];
  const totalPages = Math.ceil(total / PAGE_SIZE) || 1;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="database-page">
      <h1 className="page-title">Database</h1>
      <p className="page-desc">View and manage database tables: edit, remove, or copy rows.</p>

      <div className="database-query-section">
        <button type="button" className="database-query-trigger" onClick={handleOpenQueryWidget}>
          <span className="database-query-trigger-icon">⟩</span>
          Enter query
        </button>
      </div>

      {error && (
        <div className="database-error" role="alert">
          {error}
          <button type="button" className="database-error-dismiss" onClick={() => setError(null)}>
            ×
          </button>
        </div>
      )}

      <div className="database-layout">
        <aside className="database-tables-panel">
          <h2 className="database-panel-title">Tables</h2>
          {loading ? (
            <div className="database-loading">Loading tables…</div>
          ) : (
            <table className="database-tables-list">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Rows</th>
                </tr>
              </thead>
              <tbody>
                {tables.map((t) => (
                  <tr
                    key={t.name}
                    className={selectedTable === t.name ? "selected" : ""}
                    onClick={() => handleSelectTable(t.name)}
                  >
                    <td>{t.name}</td>
                    <td>{Number(t.count).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </aside>

        <div className="database-content">
          {selectedTable ? (
            <>
              <div className="database-content-header">
                <h2 className="database-table-name">{selectedTable}</h2>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => loadTableData(selectedTable, offset)}
                  disabled={dataLoading}
                >
                  Refresh
                </button>
              </div>
              {dataLoading ? (
                <div className="database-loading">Loading rows…</div>
              ) : (
                <>
                  <div className="database-table-wrap">
                    <table className="database-data-table">
                      <thead>
                        <tr>
                          {columns.map((col) => (
                            <th key={col}>{col}</th>
                          ))}
                          <th className="database-actions-col">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => (
                          <tr key={row.id != null ? row.id : idx}>
                            {columns.map((col) => (
                              <td key={col}>{safeString(row[col])}</td>
                            ))}
                            <td className="database-actions-cell">
                              <button
                                type="button"
                                className="database-btn database-btn-edit"
                                onClick={() => handleEdit(row)}
                                title="Edit"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="database-btn database-btn-remove"
                                onClick={() => handleRemove(row)}
                                title="Remove"
                                disabled={actionLoading}
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                className="database-btn database-btn-copy"
                                onClick={() => handleCopy(row)}
                                title="Copy row"
                                disabled={actionLoading}
                              >
                                Copy
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {total > PAGE_SIZE && (
                    <div className="database-pagination">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={offset === 0 || dataLoading}
                        onClick={() => loadTableData(selectedTable, Math.max(0, offset - PAGE_SIZE))}
                      >
                        Previous
                      </button>
                      <span className="database-pagination-info">
                        Page {currentPage} of {totalPages} ({total} rows)
                      </span>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={offset + PAGE_SIZE >= total || dataLoading}
                        onClick={() => loadTableData(selectedTable, offset + PAGE_SIZE)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="database-placeholder">Select a table to view and manage rows.</div>
          )}
        </div>
      </div>

      {queryWidgetOpen && (
        <div className="database-modal-backdrop" onClick={handleCloseQueryWidget}>
          <div className="database-query-widget" onClick={(e) => e.stopPropagation()}>
            <div className="database-query-widget-header">
              <h3 className="database-query-widget-title">Query</h3>
              <button type="button" className="database-query-widget-close" onClick={handleCloseQueryWidget} aria-label="Close">
                ×
              </button>
            </div>
            {!queryKey ? (
              <form onSubmit={handleSubmitQueryKey} className="database-query-key-form">
                <label>
                  <span>Key</span>
                  <input
                    type="password"
                    value={queryKeyInput}
                    onChange={(e) => setQueryKeyInput(e.target.value)}
                    placeholder="Enter ADMIN_QUERY_KEY"
                    autoFocus
                    autoComplete="off"
                  />
                </label>
                {queryKeyError && <div className="database-query-key-error">{queryKeyError}</div>}
                <div className="database-query-key-actions">
                  <button type="button" className="btn-secondary" onClick={handleCloseQueryWidget}>Cancel</button>
                  <button type="submit" className="btn-primary">Unlock</button>
                </div>
              </form>
            ) : (
              <div className="database-query-terminal">
                <div className="database-query-output">
                  {queryOutput.map((line, i) => (
                    <div key={i} className={`database-query-line database-query-line--${line.type}`}>
                      {line.type === "prompt" && <span className="database-query-prompt">$ </span>}
                      {line.type === "error" && <span className="database-query-prompt">! </span>}
                      {line.type === "result" ? (
                        <div className="database-query-result">
                          <div className="database-query-result-meta">({line.rowCount} row{line.rowCount !== 1 ? "s" : ""})</div>
                          <div className="database-query-result-table-wrap">
                            <table className="database-query-result-table">
                              <thead>
                                <tr>
                                  {(line.columns || []).map((c) => (
                                    <th key={c}>{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {(line.rows || []).slice(0, 100).map((row, ri) => (
                                  <tr key={ri}>
                                    {(line.columns || []).map((col) => (
                                      <td key={col}>{safeString(row[col])}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {line.rows && line.rows.length > 100 && (
                              <div className="database-query-result-truncated">… showing first 100 of {line.rows.length}</div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span>{line.text}</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="database-query-input-row">
                  <span className="database-query-prompt">$</span>
                  <textarea
                    className="database-query-input"
                    value={querySql}
                    onChange={(e) => setQuerySql(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleRunQuery();
                      }
                    }}
                    placeholder="SELECT * FROM users LIMIT 10;"
                    rows={3}
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="database-query-run"
                    onClick={handleRunQuery}
                    disabled={queryRunning || !querySql.trim()}
                  >
                    {queryRunning ? "Running…" : "Run"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {editRow && (
        <div className="database-modal-backdrop" onClick={() => setEditRow(null)}>
          <div className="database-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit row (id: {editRow.id})</h3>
            <div className="database-modal-form">
              {columns.filter((c) => c !== "id").map((col) => (
                <label key={col}>
                  <span>{col}</span>
                  <input
                    type="text"
                    value={editValues[col] ?? ""}
                    onChange={(e) => setEditValues((v) => ({ ...v, [col]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <div className="database-modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setEditRow(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveEdit}
                disabled={actionLoading}
              >
                {actionLoading ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
